import assert from "node:assert/strict";
import test from "node:test";
import request from "supertest";
import { crearApp } from "../dist/app.js";

function crearPool(ventasPorProducto = [], ventasPorMes = []) {
  const consultas = [];
  return {
    consultas,
    pool: {
      async query(sql, parametros) {
        consultas.push({ sql, parametros });
        return {
          rows: sql.includes("AS mes") ? ventasPorMes : ventasPorProducto,
        };
      },
    },
  };
}

function autenticarCooperativa(request, _response, next) {
  request.usuario = {
    id: 8,
    nombre: "Manos de la Quebrada",
    correo: "coop@feria.test",
    rol: "cooperativa",
    cooperativaId: 15,
  };
  next();
}

function autenticarComprador(request, _response, next) {
  request.usuario = {
    id: 7,
    nombre: "Comprador",
    correo: "comprador@feria.test",
    rol: "comprador",
  };
  next();
}

test("agrupa ventas propias por producto y mes", async () => {
  const pool = crearPool(
    [
      {
        producto_id: "42",
        nombre: "Miel",
        unidades: "3",
        total: "3750.50",
      },
    ],
    [{ mes: "2026-12", unidades: "3", total: "3750.50" }],
  );
  const respuesta = await request(crearApp(pool.pool, autenticarCooperativa))
    .get("/cooperativas/ventas");

  assert.equal(respuesta.status, 200);
  assert.deepEqual(respuesta.body, {
    ventasPorProducto: [
      { productoId: 42, nombre: "Miel", unidades: 3, total: 3750.5 },
    ],
    ventasPorMes: [
      { mes: "2026-12", unidades: 3, total: 3750.5 },
    ],
  });
  assert.deepEqual(pool.consultas.map((consulta) => consulta.parametros), [
    [15],
    [15],
  ]);
  assert.match(pool.consultas[0].sql, /WHERE pedido\.cooperativa_id = \$1/);
  assert.match(pool.consultas[1].sql, /AT TIME ZONE 'UTC'/);
});

test("devuelve listas vacías cuando la cooperativa todavía no tiene ventas", async () => {
  const pool = crearPool();
  const respuesta = await request(crearApp(pool.pool, autenticarCooperativa))
    .get("/cooperativas/ventas");

  assert.equal(respuesta.status, 200);
  assert.deepEqual(respuesta.body, {
    ventasPorProducto: [],
    ventasPorMes: [],
  });
});

test("requiere autenticación y rol cooperativa para consultar ventas", async () => {
  const pool = crearPool();
  const sinSesion = await request(crearApp(pool.pool)).get("/cooperativas/ventas");
  const comprador = await request(crearApp(pool.pool, autenticarComprador))
    .get("/cooperativas/ventas");

  assert.equal(sinSesion.status, 401);
  assert.deepEqual(Object.keys(sinSesion.body), ["error"]);
  assert.equal(comprador.status, 403);
  assert.deepEqual(Object.keys(comprador.body), ["error"]);
  assert.equal(pool.consultas.length, 0);
});
