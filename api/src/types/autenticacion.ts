export interface UsuarioAutenticado {
  id: number;
  rol: "comprador" | "cooperativa";
  cooperativaId?: number;
}
