import type { RequestHandler } from "express";
import type { Pool } from "pg";
import {
  cerrarSesion,
  ErrorDeAutenticacion,
  iniciarSesion,
  registrarUsuario,
} from "../services/autenticacion-service.js";
import {
  validarInicioSesion,
  validarRegistro,
} from "../validations/autenticacion-validation.js";

export function crearControladorAutenticacion(pool: Pool) {
  const registrar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const validacion = validarRegistro(request.body as unknown);

    if (!validacion.valido) {
      response.status(400).json({ error: validacion.error });
      return;
    }

    try {
      const sesion = await registrarUsuario(pool, validacion.valor);
      response.status(201).json(sesion);
    } catch (error) {
      responderErrorAutenticacion(error, response, next);
    }
  };

  const iniciar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const validacion = validarInicioSesion(request.body as unknown);

    if (!validacion.valido) {
      response.status(400).json({ error: validacion.error });
      return;
    }

    try {
      const sesion = await iniciarSesion(pool, validacion.valor);
      response.status(200).json(sesion);
    } catch (error) {
      responderErrorAutenticacion(error, response, next);
    }
  };

  const cerrar: RequestHandler = async (
    request,
    response,
    next,
  ): Promise<void> => {
    const hashTokenSesion = request.hashTokenSesion;

    if (!hashTokenSesion) {
      response.status(401).json({ error: "Se requiere una sesión autenticada." });
      return;
    }

    try {
      await cerrarSesion(pool, hashTokenSesion);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  };

  return { registrar, iniciar, cerrar };
}

function responderErrorAutenticacion(
  error: unknown,
  response: Parameters<RequestHandler>[1],
  next: Parameters<RequestHandler>[2],
): void {
  if (error instanceof ErrorDeAutenticacion) {
    response.status(error.status).json({ error: error.message });
    return;
  }

  next(error);
}
