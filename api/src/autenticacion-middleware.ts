import type { RequestHandler } from "express";
import type { Pool } from "pg";
import {
  hashearTokenSesion,
  obtenerUsuarioDeSesion,
} from "./services/autenticacion-service.js";

export function crearMiddlewareAutenticacion(pool: Pool): RequestHandler {
  return async (request, response, next): Promise<void> => {
    const coincidencia = /^Bearer ([A-Za-z0-9_-]+)$/.exec(
      request.get("authorization") ?? "",
    );

    if (!coincidencia) {
      response.status(401).json({ error: "Se requiere una sesión autenticada." });
      return;
    }

    const token = coincidencia[1];

    if (!token) {
      response.status(401).json({ error: "Se requiere una sesión autenticada." });
      return;
    }

    const hashTokenSesion = hashearTokenSesion(token);

    try {
      const usuario = await obtenerUsuarioDeSesion(pool, hashTokenSesion);

      if (!usuario) {
        response.status(401).json({ error: "La sesión no es válida o expiró." });
        return;
      }

      request.usuario = usuario;
      request.hashTokenSesion = hashTokenSesion;
      next();
    } catch (error) {
      next(error);
    }
  };
}
