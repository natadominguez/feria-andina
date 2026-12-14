import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { crearApp } from "../dist/app.js";

async function consultar(app, ruta) {
  const servidor = app.listen(0, "127.0.0.1");
  await once(servidor, "listening");

  const direccion = servidor.address();

  if (!direccion || typeof direccion === "string") {
    throw new Error("No se pudo obtener el puerto de prueba.");
  }

  try {
    return await fetch(`http://127.0.0.1:${direccion.port}${ruta}`);
  } finally {
    await new Promise((resolve, reject) => {
      servidor.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

const usuarioComprador = (request, _response, next) => {
  request.usuario = { id: 7, rol: "comprador" };
  next();
};

const usuarioCooperativa = (request, _response, next) => {
  request.usuario = { id: 8, rol: "cooperativa", cooperativaId: 15 };
  next();
};

function crearPool(productores = []) {
  const consultas = [];
  return {
    consultas,
    pool: {
      async query(sql, parametros) {
        consultas.push({ sql, parametros });
        if (sql.includes("FROM cooperativas")) {
          return { rows: [{ id: "15" }] };
        }

        return { rows: productores };
      },
    },
  };
}

test("responde 401 si no hay sesión autenticada", async () => {
  const respuesta = await consultar(crearApp({}), "/cooperativas/15/productores");

  assert.equal(respuesta.status, 401);
  assert.deepEqual(await respuesta.json(), {
    error: "Se requiere una sesión autenticada.",
  });
});

test("responde 400 si el id de cooperativa no es positivo", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioCooperativa),
    "/cooperativas/0/productores",
  );

  assert.equal(respuesta.status, 400);
  assert.equal(typeof (await respuesta.json()).error, "string");
});

test("responde 403 a compradores", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioComprador),
    "/cooperativas/15/productores",
  );

  assert.equal(respuesta.status, 403);
  assert.equal(typeof (await respuesta.json()).error, "string");
});

test("responde 403 si la cooperativa autenticada consulta otra cooperativa", async () => {
  const pool = crearPool();
  const respuesta = await consultar(
    crearApp(pool.pool, usuarioCooperativa),
    "/cooperativas/16/productores",
  );

  assert.equal(respuesta.status, 403);
  assert.deepEqual(pool.consultas, []);
});

test("lista los productores de la cooperativa autenticada", async () => {
  const pool = crearPool([
    {
      id: "42",
      cooperativa_id: "15",
      nombre: "Ana",
      apellido: "Pérez",
      telefono: null,
      localidad: "Tilcara",
      activo: true,
      created_at: new Date("2026-12-13T15:00:00.000Z"),
    },
  ]);
  const respuesta = await consultar(
    crearApp(pool.pool, usuarioCooperativa),
    "/cooperativas/15/productores",
  );

  assert.equal(respuesta.status, 200);
  assert.deepEqual(await respuesta.json(), [
    {
      id: 42,
      cooperativaId: 15,
      nombre: "Ana",
      apellido: "Pérez",
      telefono: null,
      localidad: "Tilcara",
      activo: true,
      createdAt: "2026-12-13T15:00:00.000Z",
    },
  ]);
  assert.deepEqual(pool.consultas.map((consulta) => consulta.parametros), [
    [15],
    [15],
  ]);
  assert.match(pool.consultas[1].sql, /WHERE cooperativa_id = \$1/);
});

test("responde 404 si no existe la cooperativa autenticada", async () => {
  const pool = crearPool();
  pool.pool.query = async (sql, parametros) => {
    pool.consultas.push({ sql, parametros });
    return { rows: [] };
  };
  const respuesta = await consultar(
    crearApp(pool.pool, usuarioCooperativa),
    "/cooperativas/15/productores",
  );

  assert.equal(respuesta.status, 404);
  assert.deepEqual(await respuesta.json(), {
    error: "La cooperativa no existe.",
  });
  assert.equal(pool.consultas.length, 1);
});
