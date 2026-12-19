import assert from "node:assert/strict";
import test from "node:test";
import request from "supertest";
import { crearApp } from "../dist/app.js";

const producto = {
  id: "42",
  nombre: "Miel",
  descripcion: "Miel artesanal",
  precio: "1250.50",
  stock: 6,
  activo: true,
};

function crearPool(respuestaProducto = producto) {
  const consultas = [];
  return {
    consultas,
    async query(sql, parametros = []) {
      consultas.push({ sql, parametros });

      if (sql.includes("RETURNING")) {
        return { rows: respuestaProducto ? [respuestaProducto] : [] };
      }

      return { rows: respuestaProducto ? [respuestaProducto] : [] };
    },
  };
}

function crearAppAutenticada(pool, usuario = {
  id: 8,
  nombre: "Cooperativa",
  correo: "coop@feria.test",
  rol: "cooperativa",
  cooperativaId: 15,
}) {
  return crearApp(pool, (request, _response, next) => {
    request.usuario = usuario;
    next();
  });
}

test("lista únicamente productos de la cooperativa autenticada", async () => {
  const pool = crearPool();
  const respuesta = await request(crearAppAutenticada(pool)).get(
    "/cooperativas/productos",
  );

  assert.equal(respuesta.status, 200);
  assert.deepEqual(respuesta.body, [
    {
      id: 42,
      nombre: "Miel",
      descripcion: "Miel artesanal",
      precio: 1250.5,
      stock: 6,
      activo: true,
    },
  ]);
  assert.deepEqual(pool.consultas[0].parametros, [15]);
  assert.match(pool.consultas[0].sql, /WHERE cooperativa_id = \$1/);
});

test("crea productos atribuyéndolos a la cooperativa autenticada", async () => {
  const pool = crearPool();
  const respuesta = await request(crearAppAutenticada(pool))
    .post("/cooperativas/productos")
    .send({ nombre: "Miel", precio: 1250.5, stock: 6 });

  assert.equal(respuesta.status, 201);
  assert.deepEqual(pool.consultas[0].parametros, [15, "Miel", null, 1250.5, 6]);
  assert.match(pool.consultas[0].sql, /INSERT INTO productos \(cooperativa_id/);
});

test("actualiza solo productos propios y responde 404 ante un producto ajeno", async () => {
  const pool = crearPool(null);
  const respuesta = await request(crearAppAutenticada(pool))
    .patch("/cooperativas/productos/42")
    .send({ nombre: "Miel orgánica" });

  assert.equal(respuesta.status, 404);
  assert.deepEqual(pool.consultas[0].parametros, [42, 15, "Miel orgánica"]);
  assert.match(pool.consultas[0].sql, /WHERE id = \$1 AND cooperativa_id = \$2/);
  assert.deepEqual(Object.keys(respuesta.body), ["error"]);
});

test("desactiva el producto en vez de eliminarlo físicamente", async () => {
  const pool = crearPool({ id: "42" });
  const respuesta = await request(crearAppAutenticada(pool)).delete(
    "/cooperativas/productos/42",
  );

  assert.equal(respuesta.status, 204);
  assert.deepEqual(pool.consultas[0].parametros, [42, 15]);
  assert.match(pool.consultas[0].sql, /SET activo = FALSE/);
});

test("rechaza compradores y datos de producto inválidos antes de consultar la base", async () => {
  const pool = crearPool();
  const appComprador = crearAppAutenticada(pool, {
    id: 7,
    nombre: "Comprador",
    correo: "comprador@feria.test",
    rol: "comprador",
  });
  const prohibido = await request(appComprador).get("/cooperativas/productos");

  assert.equal(prohibido.status, 403);

  const invalido = await request(crearAppAutenticada(pool))
    .post("/cooperativas/productos")
    .send({ nombre: "Miel", precio: -1, stock: 2 });

  assert.equal(invalido.status, 400);
  assert.deepEqual(Object.keys(invalido.body), ["error"]);
  assert.equal(pool.consultas.length, 0);
});
