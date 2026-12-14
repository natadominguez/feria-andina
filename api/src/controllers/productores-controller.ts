import type { NextFunction, RequestHandler, Response } from "express";
import type { Pool } from "pg";
import {
  ErrorDeCooperativa,
  listarProductores,
} from "../services/productores-service.js";
import { validarCooperativaId } from "../validations/cooperativas-validation.js";

export function crearControladorProductores(pool: Pool) {
  const listar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const idValidado = validarCooperativaId(request.params.id);

    if (!idValidado.valido) {
      response.status(400).json({ error: idValidado.error });
      return;
    }

    const usuario = request.usuario;

    if (
      usuario?.rol !== "cooperativa" ||
      usuario.cooperativaId !== idValidado.valor
    ) {
      response.status(403).json({
        error: "Solo la cooperativa dueña puede consultar sus productores.",
      });
      return;
    }

    try {
      const productores = await listarProductores(pool, idValidado.valor);
      response.status(200).json(productores);
    } catch (error) {
      responderError(error, response, next);
    }
  };

  return { listar };
}

function responderError(
  error: unknown,
  response: Response,
  next: NextFunction,
): void {
  if (error instanceof ErrorDeCooperativa) {
    response.status(error.status).json({ error: error.message });
    return;
  }

  next(error);
}
