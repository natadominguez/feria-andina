import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Pool } from "pg";
import request from "supertest";
import { crearApp } from "../dist/app.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const skipReason = testDatabaseUrl
  ? false
  : "Configura TEST_DATABASE_URL para ejecutar la integración con PostgreSQL.";

const usuarioComprador = (_request, _response, next) => {
  _request.usuario = { id: 7, rol: "comprador" };
  next();
};

async function conBaseAislada(stockInicial, ejecutar) {
  const esquema = `feria_andina_it_${randomUUID().replaceAll("-", "")}`;
  const poolAdministracion = new Pool({
    connectionString: testDatabaseUrl,
  });
  let poolPrueba;
  let esquemaCreado = false;

  try {
    await poolAdministracion.query(`CREATE SCHEMA "${esquema}"`);
    esquemaCreado = true;

    poolPrueba = new Pool({
      connectionString: testDatabaseUrl,
      options: `-c search_path=${esquema}`,
    });
    const esquemaSql = await readFile(
      new URL("../schema.sql", import.meta.url),
      "utf8",
    );
    await poolPrueba.query(esquemaSql);

    const cooperativaResultado = await poolPrueba.query(
      "INSERT INTO cooperativas (nombre) VALUES ($1) RETURNING id",
      ["Cooperativa de integración"],
    );
    const cooperativaId = Number(cooperativaResultado.rows[0].id);
    const productoResultado = await poolPrueba.query(
      `INSERT INTO productos (cooperativa_id, nombre, precio, stock)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [cooperativaId, "Producto de integración", "12.50", stockInicial],
    );
    const productoId = Number(productoResultado.rows[0].id);

    await ejecutar(poolPrueba, cooperativaId, productoId);
  } finally {
    try {
      if (poolPrueba) {
        await poolPrueba.end();
      }
    } finally {
      try {
        if (esquemaCreado) {
          await poolAdministracion.query(`DROP SCHEMA "${esquema}" CASCADE`);
        }
      } finally {
        await poolAdministracion.end();
      }
    }
  }
}

test(
  "POST /pedidos integra creación, líneas y descuento de stock en PostgreSQL",
  { skip: skipReason },
  async () => {
    await conBaseAislada(3, async (pool, cooperativaId, productoId) => {
      const respuesta = await request(crearApp(pool, usuarioComprador))
        .post("/pedidos")
        .send({
          cooperativaId,
          items: [{ productoId, cantidad: 2 }],
        });

      assert.equal(respuesta.status, 201);
      assert.equal(respuesta.body.cooperativaId, cooperativaId);
      assert.equal(respuesta.body.estado, "recibido");
      assert.deepEqual(respuesta.body.items, [
        { productoId, cantidad: 2, precioUnitario: 12.5 },
      ]);
      assert.equal(respuesta.body.total, 25);

      const producto = await pool.query(
        "SELECT stock FROM productos WHERE id = $1",
        [productoId],
      );
      const lineas = await pool.query(
        "SELECT cantidad FROM detalle_pedido WHERE producto_id = $1",
        [productoId],
      );
      assert.equal(producto.rows[0].stock, 1);
      assert.equal(lineas.rows[0].cantidad, 2);
    });
  },
);

test(
  "POST /pedidos responde 400 para un body inválido usando la app y PostgreSQL",
  { skip: skipReason },
  async () => {
    await conBaseAislada(3, async (pool, cooperativaId, productoId) => {
      const respuesta = await request(crearApp(pool, usuarioComprador))
        .post("/pedidos")
        .send({ cooperativaId, items: [] });

      assert.equal(respuesta.status, 400);
      assert.deepEqual(Object.keys(respuesta.body), ["error"]);
      assert.equal(typeof respuesta.body.error, "string");

      const producto = await pool.query(
        "SELECT stock FROM productos WHERE id = $1",
        [productoId],
      );
      const pedidos = await pool.query("SELECT id FROM pedidos");
      assert.equal(producto.rows[0].stock, 3);
      assert.equal(pedidos.rows.length, 0);
    });
  },
);

test(
  "POST /pedidos responde 409 y no crea el pedido cuando no hay stock",
  { skip: skipReason },
  async () => {
    await conBaseAislada(0, async (pool, cooperativaId, productoId) => {
      const respuesta = await request(crearApp(pool, usuarioComprador))
        .post("/pedidos")
        .send({
          cooperativaId,
          items: [{ productoId, cantidad: 1 }],
        });

      assert.equal(respuesta.status, 409);
      assert.deepEqual(Object.keys(respuesta.body), ["error"]);
      assert.match(respuesta.body.error, /stock insuficiente/i);

      const producto = await pool.query(
        "SELECT stock FROM productos WHERE id = $1",
        [productoId],
      );
      const pedidos = await pool.query("SELECT id FROM pedidos");
      assert.equal(producto.rows[0].stock, 0);
      assert.equal(pedidos.rows.length, 0);
    });
  },
);

test(
  "GET /cooperativas/ventas agrupa los pedidos propios por producto y mes",
  { skip: skipReason },
  async () => {
    await conBaseAislada(3, async (pool, cooperativaId, productoId) => {
      const segundoProducto = await pool.query(
        `INSERT INTO productos (cooperativa_id, nombre, precio, stock)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [cooperativaId, "Segundo producto", "4.00", 1],
      );
      const segundoProductoId = Number(segundoProducto.rows[0].id);
      const appComprador = crearApp(pool, usuarioComprador);
      const primerPedido = await request(appComprador)
        .post("/pedidos")
        .send({
          cooperativaId,
          items: [
            { productoId, cantidad: 2 },
            { productoId: segundoProductoId, cantidad: 1 },
          ],
        });
      const segundoPedido = await request(appComprador)
        .post("/pedidos")
        .send({
          cooperativaId,
          items: [{ productoId, cantidad: 1 }],
        });

      assert.equal(primerPedido.status, 201);
      assert.equal(segundoPedido.status, 201);
      await pool.query(
        "UPDATE pedidos SET created_at = $1 WHERE id = $2",
        ["2025-01-15T12:00:00Z", primerPedido.body.id],
      );
      await pool.query(
        "UPDATE pedidos SET created_at = $1 WHERE id = $2",
        ["2025-02-15T12:00:00Z", segundoPedido.body.id],
      );

      const autenticarCooperativa = (_request, _response, next) => {
        _request.usuario = {
          id: 8,
          rol: "cooperativa",
          cooperativaId,
        };
        next();
      };
      const resumen = await request(crearApp(pool, autenticarCooperativa))
        .get("/cooperativas/ventas");

      assert.equal(resumen.status, 200);
      assert.deepEqual(resumen.body, {
        ventasPorProducto: [
          {
            productoId,
            nombre: "Producto de integración",
            unidades: 3,
            total: 37.5,
          },
          {
            productoId: segundoProductoId,
            nombre: "Segundo producto",
            unidades: 1,
            total: 4,
          },
        ],
        ventasPorMes: [
          { mes: "2025-01", unidades: 3, total: 29 },
          { mes: "2025-02", unidades: 1, total: 12.5 },
        ],
      });
    });
  },
);
