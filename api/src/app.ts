import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from "express";
import type { Pool } from "pg";
import { crearRutasCooperativas } from "./routes/cooperativas-routes.js";
import { crearRutasPedidos } from "./routes/pedido-routes.js";
import { crearRutasProductos } from "./routes/productos-routes.js";

export function crearApp(
  pool: Pool,
  autenticar: RequestHandler = (_request, _response, next) => next(),
) {
  const app = express();

  app.use(express.json());
  app.use("/productos", crearRutasProductos(pool));
  app.use("/cooperativas", autenticar, crearRutasCooperativas(pool));
  app.use("/pedidos", autenticar, crearRutasPedidos(pool));
  app.use(manejarErrores);

  return app;
}

const manejarErrores: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (esErrorJsonMalformado(error)) {
    response.status(400).json({ error: "El body debe ser JSON válido." });
    return;
  }

  console.error(error);
  response.status(500).json({ error: "Error interno del servidor." });
};

function esErrorJsonMalformado(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  );
}
