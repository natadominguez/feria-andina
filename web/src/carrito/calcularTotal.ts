export interface ItemCarrito {
  precio: number;
  cantidad: number;
  descuento?: number;
}

export function calcularTotal(items: readonly ItemCarrito[]): number {
  let total = 0;

  for (const producto of items) {
    if (!Number.isFinite(producto.cantidad) || producto.cantidad < 0) {
      throw new Error('Cantidad inválida');
    }

    if (!Number.isFinite(producto.precio) || producto.precio < 0) {
      throw new Error('Precio inválido');
    }

    const descuento = producto.descuento ?? 0;

    if (!Number.isFinite(descuento) || descuento < 0 || descuento > 1) {
      throw new Error('Descuento inválido');
    }

    total += producto.precio * producto.cantidad * (1 - descuento);
  }

  return Math.round(Number((total * 100).toPrecision(15))) / 100;
}
