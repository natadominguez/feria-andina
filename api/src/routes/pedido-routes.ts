import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { crearControladorPedidos } from "../controllers/pedidos-controller.js";

export function crearRutasPedidos(pool: Pool): Router {
  const router = Router();
  const controlador = crearControladorPedidos(pool);

  router.use(exigirUsuario);
  router.post("/", controlador.crear);
  router.get("/:pedidoId", controlador.obtener);
  router.patch("/:pedidoId/estado", controlador.cambiarEstado);

  return router;
}

const exigirUsuario: RequestHandler = (request, response, next) => {
  if (!request.usuario) {
    response.status(401).json({ error: "Se requiere una sesión autenticada." });
    return;
  }

  next();
};
