import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { crearApp } from "../dist/app.js";

const fechaCreacion = new Date("2026-12-13T15:00:00.000Z");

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

function opcionesJson(method, body) {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

async function afirmarError(respuesta, status) {
  assert.equal(respuesta.status, status);
  const body = await respuesta.json();
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.equal(typeof body.error, "string");
}

function crearPoolCreacion({
  cooperativaExiste = true,
  productos = [
    {
      id: "42",
      cooperativa_id: "15",
      precio: "19.95",
      stock: 8,
      activo: true,
    },
  ],
} = {}) {
  const consultas = [];
  let liberado = false;

  const client = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });

      if (sql.includes("FROM cooperativas")) {
        return { rows: cooperativaExiste ? [{ id: "15" }] : [] };
      }

      if (sql.includes("FROM productos")) {
        return { rows: productos };
      }

      if (sql.includes("INSERT INTO pedidos")) {
        return {
          rows: [
            {
              id: "104",
              cooperativa_id: "15",
              estado: "recibido",
              created_at: fechaCreacion,
            },
          ],
        };
      }

      if (sql.includes("UPDATE productos")) {
        return { rows: [{ id: "42" }] };
      }

      return { rows: [] };
    },
    release() {
      liberado = true;
    },
  };

  return {
    pool: {
      async connect() {
        return client;
      },
    },
    consultas,
    fueLiberado: () => liberado,
  };
}

function filaDetallePedido({ cooperativaId = "15", estado = "recibido" } = {}) {
  return {
    id: "104",
    cooperativa_id: cooperativaId,
    estado,
    created_at: fechaCreacion,
    producto_id: "42",
    cantidad: 2,
    precio_unitario: "19.95",
  };
}

test("POST /pedidos crea un pedido usando el precio del catálogo", async () => {
  const mock = crearPoolCreacion();
  const respuesta = await consultar(
    crearApp(mock.pool, usuarioComprador),
    "/pedidos",
    opcionesJson("POST", {
      cooperativaId: 15,
      items: [{ productoId: 42, cantidad: 2 }],
    }),
  );

  assert.equal(respuesta.status, 201);
  assert.deepEqual(await respuesta.json(), {
    id: 104,
    cooperativaId: 15,
    estado: "recibido",
    items: [{ productoId: 42, cantidad: 2, precioUnitario: 19.95 }],
    total: 39.9,
    createdAt: "2026-12-13T15:00:00.000Z",
  });
  assert.ok(mock.consultas.some((consulta) => consulta.sql === "COMMIT"));
  assert.equal(mock.fueLiberado(), true);
});

test("POST /pedidos responde 401 sin sesión autenticada", async () => {
  const respuesta = await consultar(
    crearApp({}),
    "/pedidos",
    opcionesJson("POST", {
      cooperativaId: 15,
      items: [{ productoId: 42, cantidad: 1 }],
    }),
  );

  await afirmarError(respuesta, 401);
});

test("POST /pedidos rechaza precio enviado por el cliente", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioComprador),
    "/pedidos",
    opcionesJson("POST", {
      cooperativaId: 15,
      items: [{ productoId: 42, cantidad: 2, precioUnitario: 0.01 }],
    }),
  );

  await afirmarError(respuesta, 400);
});

test("POST /pedidos rechaza productos repetidos", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioComprador),
    "/pedidos",
    opcionesJson("POST", {
      cooperativaId: 15,
      items: [
        { productoId: 42, cantidad: 1 },
        { productoId: 42, cantidad: 2 },
      ],
    }),
  );

  await afirmarError(respuesta, 400);
});

test("POST /pedidos responde 403 si el usuario no es comprador", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioCooperativa),
    "/pedidos",
    opcionesJson("POST", {
      cooperativaId: 15,
      items: [{ productoId: 42, cantidad: 1 }],
    }),
  );

  await afirmarError(respuesta, 403);
});

test("POST /pedidos responde 404 si no existe la cooperativa", async () => {
  const mock = crearPoolCreacion({ cooperativaExiste: false });
  const respuesta = await consultar(
    crearApp(mock.pool, usuarioComprador),
    "/pedidos",
    opcionesJson("POST", {
      cooperativaId: 15,
      items: [{ productoId: 42, cantidad: 1 }],
    }),
  );

  await afirmarError(respuesta, 404);
  assert.ok(mock.consultas.some((consulta) => consulta.sql === "ROLLBACK"));
});

test("POST /pedidos responde 404 si no existe un producto", async () => {
  const mock = crearPoolCreacion({ productos: [] });
  const respuesta = await consultar(
    crearApp(mock.pool, usuarioComprador),
    "/pedidos",
    opcionesJson("POST", {
      cooperativaId: 15,
      items: [{ productoId: 42, cantidad: 1 }],
    }),
  );

  await afirmarError(respuesta, 404);
  assert.ok(mock.consultas.some((consulta) => consulta.sql === "ROLLBACK"));
});

test("POST /pedidos responde 409 ante producto ajeno, inactivo o sin stock", async (t) => {
  const casos = [
    {
      nombre: "producto de otra cooperativa",
      producto: {
        id: "42",
        cooperativa_id: "16",
        precio: "19.95",
        stock: 8,
        activo: true,
      },
    },
    {
      nombre: "producto inactivo",
      producto: {
        id: "42",
        cooperativa_id: "15",
        precio: "19.95",
        stock: 8,
        activo: false,
      },
    },
    {
      nombre: "stock insuficiente",
      producto: {
        id: "42",
        cooperativa_id: "15",
        precio: "19.95",
        stock: 1,
        activo: true,
      },
    },
  ];

  for (const caso of casos) {
    await t.test(caso.nombre, async () => {
      const mock = crearPoolCreacion({ productos: [caso.producto] });
      const respuesta = await consultar(
        crearApp(mock.pool, usuarioComprador),
        "/pedidos",
        opcionesJson("POST", {
          cooperativaId: 15,
          items: [{ productoId: 42, cantidad: 2 }],
        }),
      );

      await afirmarError(respuesta, 409);
      assert.ok(mock.consultas.some((consulta) => consulta.sql === "ROLLBACK"));
      assert.equal(
        mock.consultas.some((consulta) => consulta.sql.includes("INSERT INTO pedidos")),
        false,
      );
    });
  }
});

test("GET /pedidos/:pedidoId devuelve el pedido con total y líneas", async () => {
  const pool = {
    async query() {
      return { rows: [filaDetallePedido()] };
    },
  };
  const respuesta = await consultar(
    crearApp(pool, usuarioCooperativa),
    "/pedidos/104",
  );

  assert.equal(respuesta.status, 200);
  assert.deepEqual(await respuesta.json(), {
    id: 104,
    cooperativaId: 15,
    estado: "recibido",
    items: [{ productoId: 42, cantidad: 2, precioUnitario: 19.95 }],
    total: 39.9,
    createdAt: "2026-12-13T15:00:00.000Z",
  });
});

test("GET /pedidos/:pedidoId responde 403 si pertenece a otra cooperativa", async () => {
  const pool = {
    async query() {
      return { rows: [filaDetallePedido({ cooperativaId: "16" })] };
    },
  };
  const respuesta = await consultar(
    crearApp(pool, usuarioCooperativa),
    "/pedidos/104",
  );

  await afirmarError(respuesta, 403);
});

test("GET /pedidos/:pedidoId responde 404 si el pedido no existe", async () => {
  const respuesta = await consultar(
    crearApp({ async query() { return { rows: [] }; } }, usuarioCooperativa),
    "/pedidos/104",
  );

  await afirmarError(respuesta, 404);
});

test("PATCH /pedidos/:pedidoId/estado avanza el pedido", async () => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      if (sql.startsWith("UPDATE pedidos")) {
        return { rows: [{ id: "104" }] };
      }

      return { rows: [filaDetallePedido({ estado: "preparado" })] };
    },
  };
  const respuesta = await consultar(
    crearApp(pool, usuarioCooperativa),
    "/pedidos/104/estado",
    opcionesJson("PATCH", { estado: "preparado" }),
  );

  assert.equal(respuesta.status, 200);
  assert.equal((await respuesta.json()).estado, "preparado");
  assert.deepEqual(consultas[0].parametros, ["preparado", 104, 15, "recibido"]);
});

test("PATCH /pedidos/:pedidoId/estado responde 401 sin sesión autenticada", async () => {
  const respuesta = await consultar(
    crearApp({}),
    "/pedidos/104/estado",
    opcionesJson("PATCH", { estado: "preparado" }),
  );

  await afirmarError(respuesta, 401);
});

test("PATCH /pedidos/:pedidoId/estado responde 400 si el ID no es válido", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioCooperativa),
    "/pedidos/abc/estado",
    opcionesJson("PATCH", { estado: "preparado" }),
  );

  await afirmarError(respuesta, 400);
});

test("PATCH /pedidos/:pedidoId/estado responde 400 si el estado no está permitido", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioCooperativa),
    "/pedidos/104/estado",
    opcionesJson("PATCH", { estado: "recibido" }),
  );

  await afirmarError(respuesta, 400);
});

test("PATCH /pedidos/:pedidoId/estado responde 403 a compradores", async () => {
  const respuesta = await consultar(
    crearApp({}, usuarioComprador),
    "/pedidos/104/estado",
    opcionesJson("PATCH", { estado: "preparado" }),
  );

  await afirmarError(respuesta, 403);
});

test("PATCH /pedidos/:pedidoId/estado responde 404 si pertenece a otra cooperativa", async () => {
  const pool = {
    async query(sql) {
      if (sql.startsWith("UPDATE pedidos")) {
        return { rows: [] };
      }

      return { rows: [{ cooperativa_id: "16" }] };
    },
  };
  const respuesta = await consultar(
    crearApp(pool, usuarioCooperativa),
    "/pedidos/104/estado",
    opcionesJson("PATCH", { estado: "preparado" }),
  );

  await afirmarError(respuesta, 404);
});

test("PATCH /pedidos/:pedidoId/estado responde 404 si el pedido no existe", async () => {
  const pool = {
    async query() {
      return { rows: [] };
    },
  };
  const respuesta = await consultar(
    crearApp(pool, usuarioCooperativa),
    "/pedidos/104/estado",
    opcionesJson("PATCH", { estado: "preparado" }),
  );

  await afirmarError(respuesta, 404);
});

test("PATCH /pedidos/:pedidoId/estado responde 409 si la transición no está permitida", async () => {
  const pool = {
    async query(sql) {
      if (sql.startsWith("UPDATE pedidos")) {
        return { rows: [] };
      }

      return { rows: [{ cooperativa_id: "15" }] };
    },
  };
  const respuesta = await consultar(
    crearApp(pool, usuarioCooperativa),
    "/pedidos/104/estado",
    opcionesJson("PATCH", { estado: "entregado" }),
  );

  await afirmarError(respuesta, 409);
});
