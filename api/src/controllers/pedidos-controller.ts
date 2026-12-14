import type { NextFunction, RequestHandler, Response } from "express";
import type { Pool } from "pg";
import {
  cambiarEstadoPedido,
  crearPedido,
  ErrorDePedido,
  obtenerPedido,
} from "../services/pedidos-service.js";
import {
  validarCambiarEstadoPedido,
  validarCrearPedido,
  validarPedidoId,
} from "../validations/pedidos-validation.js";

export function crearControladorPedidos(pool: Pool) {
  const crear: RequestHandler = async (request, response, next): Promise<void> => {
    if (request.usuario?.rol !== "comprador") {
      response.status(403).json({ error: "Solo un comprador puede crear pedidos." });
      return;
    }

    const validacion = validarCrearPedido(request.body);

    if (!validacion.valido) {
      response.status(400).json({ error: validacion.error });
      return;
    }

    try {
      const pedido = await crearPedido(pool, validacion.valor);
      response.status(201).json(pedido);
    } catch (error) {
      responderError(error, response, next);
    }
  };

  const obtener: RequestHandler = async (request, response, next): Promise<void> => {
    const idValidado = validarPedidoId(request.params.pedidoId);

    if (!idValidado.valido) {
      response.status(400).json({ error: idValidado.error });
      return;
    }

    const usuario = request.usuario;

    if (usuario?.rol !== "cooperativa" || usuario.cooperativaId === undefined) {
      response.status(403).json({
        error: "La consulta de pedidos de compradores requiere asociar el comprador al pedido.",
      });
      return;
    }

    try {
      const pedido = await obtenerPedido(pool, idValidado.valor);

      if (pedido.cooperativaId !== usuario.cooperativaId) {
        response.status(403).json({ error: "No tienes acceso a este pedido." });
        return;
      }

      response.status(200).json(pedido);
    } catch (error) {
      responderError(error, response, next);
    }
  };

  const cambiarEstado: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const idValidado = validarPedidoId(request.params.pedidoId);

    if (!idValidado.valido) {
      response.status(400).json({ error: idValidado.error });
      return;
    }

    const validacion = validarCambiarEstadoPedido(request.body);

    if (!validacion.valido) {
      response.status(400).json({ error: validacion.error });
      return;
    }

    const usuario = request.usuario;

    if (usuario?.rol !== "cooperativa" || usuario.cooperativaId === undefined) {
      response.status(403).json({
        error: "Solo la cooperativa dueña del pedido puede cambiar su estado.",
      });
      return;
    }

    try {
      const pedido = await cambiarEstadoPedido(
        pool,
        idValidado.valor,
        usuario.cooperativaId,
        validacion.valor,
      );
      response.status(200).json(pedido);
    } catch (error) {
      responderError(error, response, next);
    }
  };

  return { crear, obtener, cambiarEstado };
}

function responderError(
  error: unknown,
  response: Response,
  next: NextFunction,
): void {
  if (error instanceof ErrorDePedido) {
    response.status(error.status).json({ error: error.message });
    return;
  }

  next(error);
}
