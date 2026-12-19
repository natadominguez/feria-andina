import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { crearControladorProductores } from "../controllers/productores-controller.js";
import { crearControladorProductosDeCooperativa } from "../controllers/productos-gestion-controller.js";
import { crearControladorVentas } from "../controllers/ventas-controller.js";

export function crearRutasCooperativas(pool: Pool): Router {
  const router = Router();
  const controladorProductores = crearControladorProductores(pool);
  const controladorProductos = crearControladorProductosDeCooperativa(pool);
  const controladorVentas = crearControladorVentas(pool);

  router.use(exigirUsuario);
  router.get("/productos", controladorProductos.listar);
  router.post("/productos", controladorProductos.crear);
  router.patch("/productos/:productoId", controladorProductos.actualizar);
  router.delete("/productos/:productoId", controladorProductos.eliminar);
  router.get("/ventas", controladorVentas.listar);
  router.get("/:id/productores", controladorProductores.listar);

  return router;
}

const exigirUsuario: RequestHandler = (request, response, next) => {
  if (!request.usuario) {
    response.status(401).json({ error: "Se requiere una sesión autenticada." });
    return;
  }

  next();
};
