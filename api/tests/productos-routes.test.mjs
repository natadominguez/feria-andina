import assert from "node:assert/strict";
import test from "node:test";
import request from "supertest";
import { crearApp } from "../dist/app.js";

function crearPool(productos = []) {
  const consultas = [];
  return {
    consultas,
    pool: {
      async query(sql, parametros) {
        consultas.push({ sql, parametros });
        return { rows: productos };
      },
    },
  };
}

async function afirmarError400(respuesta) {
  assert.equal(respuesta.status, 400);
  const body = await respuesta.body;
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.equal(typeof body.error, "string");
}

test("lista productos de una cooperativa usando columnas del catálogo y paginación", async () => {
  const pool = crearPool([
    {
      id: "42",
      nombre: "Miel",
      descripcion: "Miel de la quebrada",
      precio: "1250.50",
      stock: 6,
    },
    {
      id: "43",
      nombre: "Té",
      descripcion: null,
      precio: "800.00",
      stock: 0,
    },
  ]);

  const respuesta = await request(crearApp(pool.pool)).get(
    "/productos?cooperativaId=15&pagina=2",
  );

  assert.equal(respuesta.status, 200);
  assert.deepEqual(respuesta.body, [
    {
      id: 42,
      nombre: "Miel",
      descripcion: "Miel de la quebrada",
      precio: 1250.5,
      stock: 6,
    },
    { id: 43, nombre: "Té", precio: 800, stock: 0 },
  ]);
  assert.deepEqual(pool.consultas[0].parametros, [15, 20, 20]);
  assert.match(
    pool.consultas[0].sql,
    /SELECT id, nombre, descripcion, precio, stock\s+FROM productos/,
  );
  assert.match(pool.consultas[0].sql, /WHERE cooperativa_id = \$1 AND activo = TRUE/);
});

test("usa la primera página cuando pagina no se especifica", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool.pool)).get(
    "/productos?cooperativaId=15",
  );

  assert.equal(respuesta.status, 200);
  assert.deepEqual(pool.consultas[0].parametros, [15, 20, 0]);
});

test("responde 400 cuando falta cooperativaId", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool.pool)).get("/productos");

  await afirmarError400(respuesta);
  assert.deepEqual(pool.consultas, []);
});

test("responde 400 cuando pagina no es un entero positivo", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool.pool)).get(
    "/productos?cooperativaId=15&pagina=0",
  );

  await afirmarError400(respuesta);
  assert.deepEqual(pool.consultas, []);
});

test("responde 400 cuando cooperativaId aparece más de una vez", async () => {
  const respuesta = await request(crearApp(crearPool().pool)).get(
    "/productos?cooperativaId=15&cooperativaId=16",
  );

  await afirmarError400(respuesta);
});
