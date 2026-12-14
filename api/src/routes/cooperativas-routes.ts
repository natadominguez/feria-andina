import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { crearControladorProductores } from "../controllers/productores-controller.js";

export function crearRutasCooperativas(pool: Pool): Router {
  const router = Router();
  const controlador = crearControladorProductores(pool);

  router.use(exigirUsuario);
  router.get("/:id/productores", controlador.listar);

  return router;
}

const exigirUsuario: RequestHandler = (request, response, next) => {
  if (!request.usuario) {
    response.status(401).json({ error: "Se requiere una sesión autenticada." });
    return;
  }

  next();
};
