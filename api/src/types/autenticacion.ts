export type RolUsuario = "comprador" | "cooperativa";

export interface UsuarioAutenticado {
  id: number;
  nombre: string;
  correo: string;
  rol: RolUsuario;
  cooperativaId?: number;
}

export type UsuarioSesion = UsuarioAutenticado;

export interface SesionCreada {
  token: string;
  tipo: "Bearer";
  expiraEnSegundos: number;
  usuario: UsuarioSesion;
}
