export interface ProductoRespuesta {
  id: number;
  nombre: string;
  descripcion?: string;
  precio: number;
  stock: number;
}

export interface ProductoCatalogo extends ProductoRespuesta {
  cooperativaId: number;
  cooperativaNombre: string;
}

export interface ProductoGestion extends ProductoRespuesta {
  activo: boolean;
}

export interface CrearProductoEntrada {
  nombre: string;
  descripcion?: string | null;
  precio: number;
  stock: number;
}

export interface ActualizarProductoEntrada {
  nombre?: string;
  descripcion?: string | null;
  precio?: number;
  stock?: number;
}
