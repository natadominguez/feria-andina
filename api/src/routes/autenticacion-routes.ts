import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { crearControladorAutenticacion } from "../controllers/autenticacion-controller.js";

export function crearRutasAutenticacion(
  pool: Pool,
  autenticar: RequestHandler,
): Router {
  const router = Router();
  const controlador = crearControladorAutenticacion(pool);

  router.post("/registro", controlador.registrar);
  router.post("/login", controlador.iniciar);
  router.post("/logout", autenticar, controlador.cerrar);

  return router;
}
