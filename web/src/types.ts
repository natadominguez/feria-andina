export interface Producto {
  id: number;
  nombre: string;
  precio: number;
  stock: number;
  descripcion?: string;
  imagenUrl?: string;
  cooperativaId?: number;
  cooperativaNombre?: string;
}
