export type EstadoPedido = "recibido" | "preparado" | "entregado";

export interface ItemPedidoEntrada {
  productoId: number;
  cantidad: number;
}

export interface CrearPedidoEntrada {
  cooperativaId: number;
  items: ItemPedidoEntrada[];
}

export interface CambiarEstadoPedidoEntrada {
  estado: "preparado" | "entregado";
}

export interface ItemPedidoRespuesta {
  productoId: number;
  cantidad: number;
  precioUnitario: number;
}

export interface PedidoRespuesta {
  id: number;
  cooperativaId: number;
  estado: EstadoPedido;
  items: ItemPedidoRespuesta[];
  total: number;
  createdAt: string;
}
