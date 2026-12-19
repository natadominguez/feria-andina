import assert from "node:assert/strict";
import { createHash, scryptSync } from "node:crypto";
import test from "node:test";
import request from "supertest";
import { crearApp } from "../dist/app.js";

const contrasena = "clave-segura-123";
const sal = Buffer.alloc(16, 7);
const usuarioCooperativa = {
  id: "8",
  nombre: "Manos de la Quebrada",
  correo: "cooperativa@feria.test",
  password_hash: `scrypt$${sal.toString("base64url")}$${scryptSync(contrasena, sal, 64).toString("base64url")}`,
  rol: "cooperativa",
  cooperativa_id: "15",
};

function crearPool(usuario = usuarioCooperativa) {
  const consultas = [];
  return {
    consultas,
    async query(sql, parametros = []) {
      consultas.push({ sql, parametros });

      if (sql.includes("FROM usuarios")) {
        return { rows: usuario ? [usuario] : [] };
      }

      if (sql.includes("JOIN usuarios AS u")) {
        return {
          rows: [
            {
              id: usuario.id,
              nombre: usuario.nombre,
              correo: usuario.correo,
              rol: usuario.rol,
              cooperativa_id: usuario.cooperativa_id,
            },
          ],
        };
      }

      if (sql.includes("FROM productos")) {
        return {
          rows: [
            {
              id: "42",
              nombre: "Miel",
              descripcion: null,
              precio: "1250.00",
              stock: 4,
              activo: true,
            },
          ],
        };
      }

      return { rows: [] };
    },
    async connect() {
      return {
        async query(sql, parametros = []) {
          consultas.push({ sql, parametros });

          if (sql.includes("INSERT INTO cooperativas")) {
            return { rows: [{ id: "15" }] };
          }

          if (sql.includes("INSERT INTO usuarios")) {
            return {
              rows: [
                {
                  id: "8",
                  nombre: parametros[0],
                  correo: parametros[1],
                  password_hash: parametros[2],
                  rol: parametros[3],
                  cooperativa_id: parametros[4],
                },
              ],
            };
          }

          return { rows: [] };
        },
        release() {},
      };
    },
  };
}

test("registra una cooperativa, crea su sesión y nunca devuelve la contraseña", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool)).post("/autenticacion/registro").send({
    nombre: "Manos de la Quebrada",
    correo: " Cooperativa@Feria.Test ",
    contrasena,
    rol: "cooperativa",
  });

  assert.equal(respuesta.status, 201);
  assert.equal(respuesta.body.usuario.rol, "cooperativa");
  assert.equal(respuesta.body.usuario.cooperativaId, 15);
  assert.equal(respuesta.body.usuario.correo, "cooperativa@feria.test");
  assert.equal(respuesta.body.tipo, "Bearer");
  assert.equal(respuesta.body.expiraEnSegundos, 86400);
  assert.equal(Object.hasOwn(respuesta.body.usuario, "password_hash"), false);
  const consultaUsuario = pool.consultas.find(({ sql }) =>
    sql.includes("INSERT INTO usuarios"),
  );
  assert.equal(consultaUsuario.parametros[1], "cooperativa@feria.test");
  assert.match(consultaUsuario.parametros[2], /^scrypt\$/);
  assert.match(
    pool.consultas.find(({ sql }) => sql.includes("INSERT INTO sesiones")).parametros[0],
    /^[a-f0-9]{64}$/,
  );
  assert.equal(
    pool.consultas.some(({ parametros }) => parametros.includes(contrasena)),
    false,
  );
});

test("el inicio de sesión reconoce el rol y acepta el correo sin distinguir mayúsculas", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool)).post("/autenticacion/login").send({
    correo: "COOPERATIVA@FERIA.TEST",
    contrasena,
  });

  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.body.usuario.rol, "cooperativa");
  assert.equal(respuesta.body.usuario.cooperativaId, 15);
  assert.equal(pool.consultas[0].parametros[0], "cooperativa@feria.test");
});

test("el comprador puede iniciar sesión y la contraseña incorrecta no crea una sesión", async () => {
  const usuarioComprador = {
    ...usuarioCooperativa,
    correo: "comprador@feria.test",
    rol: "comprador",
    cooperativa_id: null,
  };
  const pool = crearPool(usuarioComprador);
  const respuesta = await request(crearApp(pool)).post("/autenticacion/login").send({
    correo: "comprador@feria.test",
    contrasena,
  });

  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.body.usuario.rol, "comprador");
  assert.equal(Object.hasOwn(respuesta.body.usuario, "cooperativaId"), false);

  const poolContrasenaIncorrecta = crearPool(usuarioComprador);
  const respuestaInvalida = await request(crearApp(poolContrasenaIncorrecta))
    .post("/autenticacion/login")
    .send({ correo: "comprador@feria.test", contrasena: "otra-clave-incorrecta" });

  assert.equal(respuestaInvalida.status, 401);
  assert.deepEqual(Object.keys(respuestaInvalida.body), ["error"]);
  assert.equal(poolContrasenaIncorrecta.consultas.length, 1);
});

test("una sesión Bearer habilita rutas protegidas y logout la invalida", async () => {
  const pool = crearPool();
  const app = crearApp(pool);
  const login = await request(app).post("/autenticacion/login").send({
    correo: usuarioCooperativa.correo,
    contrasena,
  });
  const token = login.body.token;

  const productos = await request(app)
    .get("/cooperativas/productos")
    .set("Authorization", `Bearer ${token}`);

  assert.equal(productos.status, 200);
  assert.equal(productos.body[0].nombre, "Miel");

  const logout = await request(app)
    .post("/autenticacion/logout")
    .set("Authorization", `Bearer ${token}`);

  assert.equal(logout.status, 204);
  assert.equal(
    pool.consultas.find(({ sql }) => sql.includes("DELETE FROM sesiones")).parametros[0],
    createHash("sha256").update(token).digest("hex"),
  );
});

test("rechaza datos de registro inválidos con { error }", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool))
    .post("/autenticacion/registro")
    .send({
      nombre: "Coop",
      correo: "correo-invalido",
      contrasena: "corta",
      rol: "administrador",
    });

  assert.equal(respuesta.status, 400);
  assert.deepEqual(Object.keys(respuesta.body), ["error"]);
  assert.equal(pool.consultas.length, 0);
});

test("responde 409 y revierte el alta de cooperativa si el correo ya existe", async () => {
  const consultas = [];
  const pool = {
    async query() {
      return { rows: [] };
    },
    async connect() {
      return {
        async query(sql) {
          consultas.push(sql);

          if (sql.includes("INSERT INTO usuarios")) {
            throw {
              code: "23505",
              constraint: "usuarios_correo_unique",
            };
          }

          return {
            rows: sql.includes("INSERT INTO cooperativas")
              ? [{ id: "15" }]
              : [],
          };
        },
        release() {},
      };
    },
  };
  const respuesta = await request(crearApp(pool)).post("/autenticacion/registro").send({
    nombre: "Otra cooperativa",
    correo: "cooperativa@feria.test",
    contrasena,
    rol: "cooperativa",
  });

  assert.equal(respuesta.status, 409);
  assert.deepEqual(Object.keys(respuesta.body), ["error"]);
  assert.equal(consultas.includes("ROLLBACK"), true);
});

test("rechaza una contraseña de inicio demasiado larga antes de consultar la base", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool)).post("/autenticacion/login").send({
    correo: usuarioCooperativa.correo,
    contrasena: "x".repeat(129),
  });

  assert.equal(respuesta.status, 400);
  assert.deepEqual(Object.keys(respuesta.body), ["error"]);
  assert.equal(pool.consultas.length, 0);
});
