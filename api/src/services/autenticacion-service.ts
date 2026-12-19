import {
  createHash,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import type { Pool, PoolClient, QueryResultRow } from "pg";
import type {
  RolUsuario,
  SesionCreada,
  UsuarioAutenticado,
  UsuarioSesion,
} from "../types/autenticacion.js";
import type {
  DatosInicioSesion,
  DatosRegistro,
} from "../validations/autenticacion-validation.js";

const DURACION_SESION_SEGUNDOS = 60 * 60 * 24;
const LONGITUD_CLAVE_DERIVADA = 64;

interface UsuarioRow extends QueryResultRow {
  id: string;
  nombre: string;
  correo: string;
  password_hash: string;
  rol: RolUsuario;
  cooperativa_id: string | null;
}

interface CooperativaRow extends QueryResultRow {
  id: string;
}

interface SesionUsuarioRow extends QueryResultRow {
  id: string;
  nombre: string;
  correo: string;
  rol: RolUsuario;
  cooperativa_id: string | null;
}

export class ErrorDeAutenticacion extends Error {
  constructor(
    public readonly status: 401 | 409,
    message: string,
  ) {
    super(message);
    this.name = "ErrorDeAutenticacion";
  }
}

export async function registrarUsuario(
  pool: Pool,
  datos: DatosRegistro,
): Promise<SesionCreada> {
  const passwordHash = await crearHashContrasena(datos.contrasena);
  const token = randomBytes(32).toString("base64url");
  const client = await pool.connect();
  let transaccionIniciada = false;

  try {
    await client.query("BEGIN");
    transaccionIniciada = true;

    let cooperativaId: string | null = null;

    if (datos.rol === "cooperativa") {
      const cooperativa = await client.query<CooperativaRow>(
        `INSERT INTO cooperativas (nombre)
         VALUES ($1)
         RETURNING id`,
        [datos.nombre],
      );
      const filaCooperativa = cooperativa.rows[0];

      if (!filaCooperativa) {
        throw new Error("PostgreSQL no devolvió la cooperativa recién creada.");
      }

      cooperativaId = filaCooperativa.id;
    }

    const usuarioCreado = await client.query<UsuarioRow>(
      `INSERT INTO usuarios (nombre, correo, password_hash, rol, cooperativa_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, nombre, correo, password_hash, rol, cooperativa_id`,
      [datos.nombre, datos.correo, passwordHash, datos.rol, cooperativaId],
    );
    const usuario = usuarioCreado.rows[0];

    if (!usuario) {
      throw new Error("PostgreSQL no devolvió el usuario recién creado.");
    }

    await insertarSesion(client, token, usuario.id);
    await client.query("COMMIT");
    transaccionIniciada = false;

    return crearRespuestaSesion(token, usuario);
  } catch (error) {
    if (transaccionIniciada) {
      await revertirTransaccion(client, error);
    }

    if (esCorreoDuplicado(error)) {
      throw new ErrorDeAutenticacion(409, "Ya existe una cuenta con ese correo.");
    }

    throw error;
  } finally {
    client.release();
  }
}

export async function iniciarSesion(
  pool: Pool,
  datos: DatosInicioSesion,
): Promise<SesionCreada> {
  const resultado = await pool.query<UsuarioRow>(
    `SELECT id, nombre, correo, password_hash, rol, cooperativa_id
     FROM usuarios
     WHERE correo = $1`,
    [datos.correo],
  );
  const usuario = resultado.rows[0];

  if (!usuario || !(await verificarContrasena(datos.contrasena, usuario.password_hash))) {
    throw new ErrorDeAutenticacion(401, "Correo o contraseña incorrectos.");
  }

  const token = randomBytes(32).toString("base64url");
  await insertarSesion(pool, token, usuario.id);
  return crearRespuestaSesion(token, usuario);
}

export async function cerrarSesion(
  pool: Pool,
  hashTokenSesion: string,
): Promise<void> {
  await pool.query("DELETE FROM sesiones WHERE token_hash = $1", [hashTokenSesion]);
}

export function hashearTokenSesion(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function obtenerUsuarioDeSesion(
  pool: Pool,
  hashTokenSesion: string,
): Promise<UsuarioAutenticado | null> {
  const resultado = await pool.query<SesionUsuarioRow>(
    `SELECT u.id, u.nombre, u.correo, u.rol, u.cooperativa_id
     FROM sesiones AS s
     JOIN usuarios AS u ON u.id = s.usuario_id
     WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP`,
    [hashTokenSesion],
  );
  const usuario = resultado.rows[0];

  return usuario ? convertirUsuarioAutenticado(usuario) : null;
}

async function insertarSesion(
  cliente: Pool | PoolClient,
  token: string,
  usuarioId: string,
): Promise<void> {
  await cliente.query(
    `INSERT INTO sesiones (token_hash, usuario_id, expires_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP + ($3 * INTERVAL '1 second'))`,
    [hashearTokenSesion(token), usuarioId, DURACION_SESION_SEGUNDOS],
  );
}

async function crearHashContrasena(contrasena: string): Promise<string> {
  const sal = randomBytes(16);
  const clave = await derivarClave(contrasena, sal);
  return `scrypt$${sal.toString("base64url")}$${clave.toString("base64url")}`;
}

async function verificarContrasena(
  contrasena: string,
  hashAlmacenado: string,
): Promise<boolean> {
  const partes = hashAlmacenado.split("$");

  if (
    partes.length !== 3 ||
    partes[0] !== "scrypt" ||
    !partes[1] ||
    !partes[2] ||
    !/^[A-Za-z0-9_-]+$/.test(partes[1]) ||
    !/^[A-Za-z0-9_-]+$/.test(partes[2])
  ) {
    throw new Error("El hash de contraseña almacenado tiene un formato inválido.");
  }

  const sal = Buffer.from(partes[1], "base64url");
  const claveEsperada = Buffer.from(partes[2], "base64url");

  if (claveEsperada.length !== LONGITUD_CLAVE_DERIVADA) {
    throw new Error("El hash de contraseña almacenado tiene una longitud inválida.");
  }

  const claveCalculada = await derivarClave(contrasena, sal);
  return timingSafeEqual(claveCalculada, claveEsperada);
}

function derivarClave(contrasena: string, sal: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(contrasena, sal, LONGITUD_CLAVE_DERIVADA, (error, clave) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(clave);
    });
  });
}

function crearRespuestaSesion(
  token: string,
  usuario: UsuarioRow,
): SesionCreada {
  const { password_hash: _passwordHash, ...usuarioSinHash } = usuario;
  return {
    token,
    tipo: "Bearer",
    expiraEnSegundos: DURACION_SESION_SEGUNDOS,
    usuario: convertirUsuarioAutenticado(usuarioSinHash),
  };
}

function convertirUsuarioAutenticado(
  usuario: Omit<UsuarioRow, "password_hash"> | SesionUsuarioRow,
): UsuarioSesion {
  const id = Number(usuario.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error("PostgreSQL devolvió un identificador de usuario inválido.");
  }

  if (usuario.rol === "cooperativa") {
    if (usuario.cooperativa_id === null) {
      throw new Error("El usuario cooperativa no tiene una cooperativa asociada.");
    }

    const cooperativaId = Number(usuario.cooperativa_id);

    if (!Number.isSafeInteger(cooperativaId) || cooperativaId < 1) {
      throw new Error("PostgreSQL devolvió un ID de cooperativa inválido.");
    }

    return {
      id,
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: usuario.rol,
      cooperativaId,
    };
  }

  if (usuario.cooperativa_id !== null) {
    throw new Error("El usuario comprador tiene una cooperativa asociada.");
  }

  return {
    id,
    nombre: usuario.nombre,
    correo: usuario.correo,
    rol: usuario.rol,
  };
}

async function revertirTransaccion(
  cliente: PoolClient,
  errorOriginal: unknown,
): Promise<void> {
  try {
    await cliente.query("ROLLBACK");
  } catch (errorRollback) {
    throw new AggregateError(
      [errorOriginal, errorRollback],
      "Falló el registro y también el rollback de la transacción.",
    );
  }
}

function esCorreoDuplicado(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505" &&
    "constraint" in error &&
    error.constraint === "usuarios_correo_unique"
  );
}
