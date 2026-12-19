import type { RequestHandler } from "express";
import type { Pool } from "pg";
import { listarProductos } from "../services/productos-service.js";
import { validarParametrosProductos } from "../validations/productos-validation.js";

export function crearControladorProductos(pool: Pool) {
  const listar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const validacion = validarParametrosProductos(request.query);

    if (!validacion.valido) {
      response.status(400).json({ error: validacion.error });
      return;
    }

    try {
      const productos = await listarProductos(
        pool,
        validacion.valor.cooperativaId,
        validacion.valor.pagina,
        validacion.valor.nombre,
      );
      response.status(200).json(productos);
    } catch (error) {
      next(error);
    }
  };

  return { listar };
}
