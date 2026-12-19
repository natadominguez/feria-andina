import type { RequestHandler } from "express";
import type { Pool } from "pg";
import {
  actualizarProducto,
  crearProducto,
  desactivarProducto,
  ErrorDeProducto,
  listarProductosDeCooperativa,
} from "../services/productos-gestion-service.js";
import {
  validarActualizarProducto,
  validarCrearProducto,
  validarProductoId,
} from "../validations/productos-validation.js";

export function crearControladorProductosDeCooperativa(pool: Pool) {
  const listar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const cooperativaId = obtenerCooperativaId(request.usuario);

    if (cooperativaId === null) {
      response.status(403).json({ error: "Solo una cooperativa puede gestionar productos." });
      return;
    }

    try {
      const productos = await listarProductosDeCooperativa(pool, cooperativaId);
      response.status(200).json(productos);
    } catch (error) {
      next(error);
    }
  };

  const crear: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const cooperativaId = obtenerCooperativaId(request.usuario);

    if (cooperativaId === null) {
      response.status(403).json({ error: "Solo una cooperativa puede gestionar productos." });
      return;
    }

    const validacion = validarCrearProducto(request.body as unknown);

    if (!validacion.valido) {
      response.status(400).json({ error: validacion.error });
      return;
    }

    try {
      const producto = await crearProducto(
        pool,
        cooperativaId,
        validacion.valor,
      );
      response.status(201).json(producto);
    } catch (error) {
      next(error);
    }
  };

  const actualizar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const cooperativaId = obtenerCooperativaId(request.usuario);

    if (cooperativaId === null) {
      response.status(403).json({ error: "Solo una cooperativa puede gestionar productos." });
      return;
    }

    const idValidado = validarProductoId(request.params.productoId);

    if (!idValidado.valido) {
      response.status(400).json({ error: idValidado.error });
      return;
    }

    const validacion = validarActualizarProducto(request.body as unknown);

    if (!validacion.valido) {
      response.status(400).json({ error: validacion.error });
      return;
    }

    try {
      const producto = await actualizarProducto(
        pool,
        cooperativaId,
        idValidado.valor,
        validacion.valor,
      );
      response.status(200).json(producto);
    } catch (error) {
      if (error instanceof ErrorDeProducto) {
        response.status(error.status).json({ error: error.message });
        return;
      }

      next(error);
    }
  };

  const eliminar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const cooperativaId = obtenerCooperativaId(request.usuario);

    if (cooperativaId === null) {
      response.status(403).json({ error: "Solo una cooperativa puede gestionar productos." });
      return;
    }

    const idValidado = validarProductoId(request.params.productoId);

    if (!idValidado.valido) {
      response.status(400).json({ error: idValidado.error });
      return;
    }

    try {
      await desactivarProducto(pool, cooperativaId, idValidado.valor);
      response.status(204).end();
    } catch (error) {
      if (error instanceof ErrorDeProducto) {
        response.status(error.status).json({ error: error.message });
        return;
      }

      next(error);
    }
  };

  return { listar, crear, actualizar, eliminar };
}

function obtenerCooperativaId(
  usuario: { rol: string; cooperativaId?: number } | undefined,
): number | null {
  if (
    usuario?.rol !== "cooperativa" ||
    usuario.cooperativaId === undefined
  ) {
    return null;
  }

  return usuario.cooperativaId;
}
