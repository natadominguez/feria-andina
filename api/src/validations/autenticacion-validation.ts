import type { RolUsuario } from "../types/autenticacion.js";

export interface DatosRegistro {
  nombre: string;
  correo: string;
  contrasena: string;
  rol: RolUsuario;
}

export interface DatosInicioSesion {
  correo: string;
  contrasena: string;
}

export type ResultadoValidacion<T> =
  | { valido: true; valor: T }
  | { valido: false; error: string };

export function validarRegistro(
  entrada: unknown,
): ResultadoValidacion<DatosRegistro> {
  if (
    !esObjeto(entrada) ||
    !tieneSoloClaves(entrada, ["nombre", "correo", "contrasena", "rol"])
  ) {
    return { valido: false, error: "El body de registro no tiene el formato esperado." };
  }

  if (
    typeof entrada.nombre !== "string" ||
    entrada.nombre.trim().length < 2 ||
    entrada.nombre.trim().length > 150
  ) {
    return { valido: false, error: "nombre debe tener entre 2 y 150 caracteres." };
  }

  const correo = normalizarCorreo(entrada.correo);

  if (correo === null) {
    return { valido: false, error: "correo debe ser una dirección válida." };
  }

  if (
    typeof entrada.contrasena !== "string" ||
    entrada.contrasena.length < 10 ||
    entrada.contrasena.length > 128
  ) {
    return {
      valido: false,
      error: "contrasena debe tener entre 10 y 128 caracteres.",
    };
  }

  if (entrada.rol !== "cooperativa" && entrada.rol !== "comprador") {
    return { valido: false, error: "rol debe ser cooperativa o comprador." };
  }

  return {
    valido: true,
    valor: {
      nombre: entrada.nombre.trim(),
      correo,
      contrasena: entrada.contrasena,
      rol: entrada.rol,
    },
  };
}

export function validarInicioSesion(
  entrada: unknown,
): ResultadoValidacion<DatosInicioSesion> {
  if (!esObjeto(entrada) || !tieneSoloClaves(entrada, ["correo", "contrasena"])) {
    return {
      valido: false,
      error: "El body de inicio de sesión no tiene el formato esperado.",
    };
  }

  const correo = normalizarCorreo(entrada.correo);

  if (correo === null) {
    return { valido: false, error: "correo debe ser una dirección válida." };
  }

  if (
    typeof entrada.contrasena !== "string" ||
    entrada.contrasena.length === 0 ||
    entrada.contrasena.length > 128
  ) {
    return {
      valido: false,
      error: "contrasena debe tener entre 1 y 128 caracteres.",
    };
  }

  return { valido: true, valor: { correo, contrasena: entrada.contrasena } };
}

function normalizarCorreo(entrada: unknown): string | null {
  if (typeof entrada !== "string") {
    return null;
  }

  const correo = entrada.trim().toLowerCase();

  return correo.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
    ? correo
    : null;
}

function esObjeto(entrada: unknown): entrada is Record<string, unknown> {
  return typeof entrada === "object" && entrada !== null && !Array.isArray(entrada);
}

function tieneSoloClaves(
  entrada: Record<string, unknown>,
  clavesPermitidas: string[],
): boolean {
  const claves = Object.keys(entrada);
  return (
    clavesPermitidas.every((clave) => Object.hasOwn(entrada, clave)) &&
    claves.every((clave) => clavesPermitidas.includes(clave))
  );
}
