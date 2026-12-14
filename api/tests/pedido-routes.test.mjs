import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { crearApp } from "../dist/app.js";

async function consultar(app, ruta, opciones = {}) {
  const servidor = app.listen(0, "127.0.0.1");
  await once(servidor, "listening");

  const direccion = servidor.address();

  if (!direccion || typeof direccion === "string") {
    throw new Error("No se pudo obtener el puerto de prueba.");
  }

  try {
    return await fetch(`http://127.0.0.1:${direccion.port}${ruta}`, opciones);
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

test("responde 401 en rutas sin identidad autenticada", async () => {
  const respuesta = await consultar(crearApp({}), "/pedidos/1");

  assert.equal(respuesta.status, 401);
  assert.deepEqual(await respuesta.json(), {
    error: "Se requiere una sesión autenticada.",
  });
});

test("responde 400 y { error } ante un body de creación inválido", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioComprador),
    "/pedidos",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cooperativaId: 15, items: [] }),
    },
  );

  assert.equal(respuesta.status, 400);
  assert.equal(typeof (await respuesta.json()).error, "string");
});

test("responde 400 y { error } ante JSON mal formado", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioComprador),
    "/pedidos",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    },
  );

  assert.equal(respuesta.status, 400);
  assert.equal(typeof (await respuesta.json()).error, "string");
});

test("responde 400 ante un pedidoId mal formado", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioCooperativa),
    "/pedidos/abc",
  );

  assert.equal(respuesta.status, 400);
  assert.equal(typeof (await respuesta.json()).error, "string");
});

test("responde 403 a compradores hasta poder asociarlos con sus pedidos", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioComprador),
    "/pedidos/1",
  );

  assert.equal(respuesta.status, 403);
  assert.equal(typeof (await respuesta.json()).error, "string");
});
