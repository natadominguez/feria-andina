import type { UsuarioAutenticado } from "./autenticacion.js";

declare global {
  namespace Express {
    interface Request {
      usuario?: UsuarioAutenticado;
    }
  }
}

export {};
