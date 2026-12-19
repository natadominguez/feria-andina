import type { Pool, QueryResultRow } from "pg";

export interface VentaPorProducto {
  productoId: number;
  nombre: string;
  unidades: number;
  total: number;
}

export interface VentaPorMes {
  mes: string;
  unidades: number;
  total: number;
}

export interface ResumenVentas {
  ventasPorProducto: VentaPorProducto[];
  ventasPorMes: VentaPorMes[];
}

interface VentaProductoRow extends QueryResultRow {
  producto_id: string;
  nombre: string;
  unidades: string;
  total: string;
}

interface VentaMesRow extends QueryResultRow {
  mes: string;
  unidades: string;
  total: string;
}

export async function obtenerResumenVentas(
  pool: Pool,
  cooperativaId: number,
): Promise<ResumenVentas> {
  const productos = await pool.query<VentaProductoRow>(
    `SELECT
       producto.id AS producto_id,
       producto.nombre,
       SUM(detalle.cantidad)::text AS unidades,
       SUM(detalle.cantidad * detalle.precio_unitario)::text AS total
     FROM detalle_pedido AS detalle
     JOIN pedidos AS pedido
       ON pedido.id = detalle.pedido_id
      AND pedido.cooperativa_id = detalle.cooperativa_id
     JOIN productos AS producto
       ON producto.id = detalle.producto_id
      AND producto.cooperativa_id = detalle.cooperativa_id
     WHERE pedido.cooperativa_id = $1
     GROUP BY producto.id, producto.nombre
     ORDER BY SUM(detalle.cantidad * detalle.precio_unitario) DESC,
              producto.nombre, producto.id`,
    [cooperativaId],
  );
  const meses = await pool.query<VentaMesRow>(
    `SELECT
       TO_CHAR(
         DATE_TRUNC('month', pedido.created_at AT TIME ZONE 'UTC'),
         'YYYY-MM'
       ) AS mes,
       SUM(detalle.cantidad)::text AS unidades,
       SUM(detalle.cantidad * detalle.precio_unitario)::text AS total
     FROM detalle_pedido AS detalle
     JOIN pedidos AS pedido
       ON pedido.id = detalle.pedido_id
      AND pedido.cooperativa_id = detalle.cooperativa_id
     WHERE pedido.cooperativa_id = $1
     GROUP BY DATE_TRUNC('month', pedido.created_at AT TIME ZONE 'UTC')
     ORDER BY DATE_TRUNC('month', pedido.created_at AT TIME ZONE 'UTC')`,
    [cooperativaId],
  );

  return {
    ventasPorProducto: productos.rows.map((venta) => ({
      productoId: numeroSeguro(venta.producto_id, "productoId"),
      nombre: venta.nombre,
      unidades: unidadesSeguras(venta.unidades),
      total: montoSeguro(venta.total),
    })),
    ventasPorMes: meses.rows.map((venta) => ({
      mes: mesSeguro(venta.mes),
      unidades: unidadesSeguras(venta.unidades),
      total: montoSeguro(venta.total),
    })),
  };
}

function numeroSeguro(valor: string, campo: string): number {
  const numero = Number(valor);

  if (!Number.isSafeInteger(numero) || numero < 1) {
    throw new Error(`PostgreSQL devolvió un ${campo} fuera del rango seguro.`);
  }

  return numero;
}

function unidadesSeguras(valor: string): number {
  return numeroSeguro(valor, "total de unidades");
}

function montoSeguro(valor: string): number {
  const coincidencia = /^(\d+)(?:\.(\d+))?$/.exec(valor);

  if (!coincidencia || !coincidencia[1]) {
    throw new Error("PostgreSQL devolvió un total de ventas con formato inválido.");
  }

  const decimales = coincidencia[2] ?? "";
  const centavosAdicionales = decimales.slice(2);

  if (/[1-9]/.test(centavosAdicionales)) {
    throw new Error("Un total de ventas tiene más precisión que dos decimales.");
  }

  const centavos = BigInt(coincidencia[1]) * 100n +
    BigInt(decimales.slice(0, 2).padEnd(2, "0") || "00");

  if (centavos > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Un total de ventas excede el rango seguro de JavaScript.");
  }

  return Number(centavos) / 100;
}

function mesSeguro(valor: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(valor)) {
    throw new Error("PostgreSQL devolvió un mes de ventas con formato inválido.");
  }

  return valor;
}
