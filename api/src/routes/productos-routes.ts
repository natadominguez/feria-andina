import { Router } from "express";
import type { Pool } from "pg";
import { crearControladorProductos } from "../controllers/productos-controller.js";

export function crearRutasProductos(pool: Pool): Router {
  const router = Router();
  const controlador = crearControladorProductos(pool);

  router.get("/", controlador.listar);

  return router;
}
