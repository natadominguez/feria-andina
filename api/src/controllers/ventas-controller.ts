import type { RequestHandler } from "express";
import type { Pool } from "pg";
import { obtenerResumenVentas } from "../services/ventas-service.js";

export function crearControladorVentas(pool: Pool) {
  const listar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const usuario = request.usuario;

    if (
      usuario?.rol !== "cooperativa" ||
      usuario.cooperativaId === undefined
    ) {
      response.status(403).json({ error: "Solo una cooperativa puede consultar sus ventas." });
      return;
    }

    try {
      const resumen = await obtenerResumenVentas(pool, usuario.cooperativaId);
      response.status(200).json(resumen);
    } catch (error) {
      next(error);
    }
  };

  return { listar };
}
