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
      cooperativaId: "15",
      cooperativaNombre: "Manos de la Quebrada",
      nombre: "Miel",
      descripcion: "Miel de la quebrada",
      precio: "1250.50",
      stock: 6,
    },
    {
      id: "43",
      cooperativaId: "15",
      cooperativaNombre: "Manos de la Quebrada",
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
      cooperativaId: 15,
      cooperativaNombre: "Manos de la Quebrada",
      nombre: "Miel",
      descripcion: "Miel de la quebrada",
      precio: 1250.5,
      stock: 6,
    },
    {
      id: 43,
      cooperativaId: 15,
      cooperativaNombre: "Manos de la Quebrada",
      nombre: "Té",
      precio: 800,
      stock: 0,
    },
  ]);
  assert.deepEqual(pool.consultas[0].parametros, [15, 20, 20]);
  assert.match(
    pool.consultas[0].sql,
    /SELECT p\.id, p\.cooperativa_id AS "cooperativaId",\s+c\.nombre AS "cooperativaNombre"/,
  );
  assert.match(pool.consultas[0].sql, /p\.activo = TRUE AND p\.cooperativa_id = \$1/);
});

test("lista globalmente los productos si no se filtra por cooperativa", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool.pool)).get("/productos");

  assert.equal(respuesta.status, 200);
  assert.deepEqual(pool.consultas[0].parametros, [20, 0]);
  assert.match(pool.consultas[0].sql, /WHERE p\.activo = TRUE\s+ORDER BY/);
});

test("filtra productos por nombre sin distinguir mayúsculas", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool.pool)).get(
    "/productos?nombre=miel",
  );

  assert.equal(respuesta.status, 200);
  assert.deepEqual(pool.consultas[0].parametros, ["miel", 20, 0]);
  assert.match(
    pool.consultas[0].sql,
    /POSITION\(LOWER\(\$1\) IN LOWER\(p\.nombre\)\) > 0/,
  );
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

test("responde 400 si el nombre aparece más de una vez", async () => {
  const respuesta = await request(crearApp(crearPool().pool)).get(
    "/productos?nombre=miel&nombre=te",
  );

  await afirmarError400(respuesta);
});

test("responde 400 si el nombre de búsqueda supera 150 caracteres", async () => {
  const respuesta = await request(crearApp(crearPool().pool)).get(
    `/productos?nombre=${"a".repeat(151)}`,
  );

  await afirmarError400(respuesta);
});
