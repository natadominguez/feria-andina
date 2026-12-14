import type { Pool, PoolClient, QueryResultRow } from "pg";
import type {
  CambiarEstadoPedidoEntrada,
  CrearPedidoEntrada,
  EstadoPedido,
  ItemPedidoRespuesta,
  PedidoRespuesta,
} from "../types/pedidos.js";

interface CooperativaRow extends QueryResultRow {
  id: string;
}

interface PedidoCooperativaRow extends QueryResultRow {
  cooperativa_id: string;
}

interface ProductoRow extends QueryResultRow {
  id: string;
  cooperativa_id: string;
  precio: string;
  stock: number;
  activo: boolean;
}

interface PedidoRow extends QueryResultRow {
  id: string;
  cooperativa_id: string;
  estado: EstadoPedido;
  created_at: Date;
}

interface DetallePedidoRow extends PedidoRow {
  producto_id: string | null;
  cantidad: number | null;
  precio_unitario: string | null;
}

export class ErrorDePedido extends Error {
  constructor(
    public readonly status: 403 | 404 | 409,
    message: string,
  ) {
    super(message);
    this.name = "ErrorDePedido";
  }
}

export async function crearPedido(
  pool: Pool,
  entrada: CrearPedidoEntrada,
): Promise<PedidoRespuesta> {
  const client = await pool.connect();
  let transaccionIniciada = false;

  try {
    await client.query("BEGIN");
    transaccionIniciada = true;

    const cooperativa = await client.query<CooperativaRow>(
      "SELECT id FROM cooperativas WHERE id = $1",
      [entrada.cooperativaId],
    );

    if (cooperativa.rows.length === 0) {
      throw new ErrorDePedido(404, "La cooperativa no existe.");
    }

    const productos = await client.query<ProductoRow>(
      `SELECT id, cooperativa_id, precio, stock, activo
       FROM productos
       WHERE id = ANY($1::bigint[])
       ORDER BY id
       FOR UPDATE`,
      [entrada.items.map((item) => item.productoId)],
    );
    const productosPorId = new Map(
      productos.rows.map((producto) => [producto.id, producto]),
    );

    for (const item of entrada.items) {
      const producto = productosPorId.get(String(item.productoId));

      if (!producto) {
        throw new ErrorDePedido(
          404,
          `El producto ${item.productoId} no existe.`,
        );
      }

      if (Number(producto.cooperativa_id) !== entrada.cooperativaId) {
        throw new ErrorDePedido(
          409,
          `El producto ${item.productoId} no pertenece a la cooperativa indicada.`,
        );
      }

      if (!producto.activo) {
        throw new ErrorDePedido(
          409,
          `El producto ${item.productoId} está inactivo.`,
        );
      }

      if (producto.stock < item.cantidad) {
        throw new ErrorDePedido(
          409,
          `Stock insuficiente para el producto ${item.productoId}.`,
        );
      }
    }

    const pedidoInsertado = await client.query<PedidoRow>(
      `INSERT INTO pedidos (cooperativa_id)
       VALUES ($1)
       RETURNING id, cooperativa_id, estado, created_at`,
      [entrada.cooperativaId],
    );
    const pedido = pedidoInsertado.rows[0];

    if (!pedido) {
      throw new Error("PostgreSQL no devolvió el pedido recién creado.");
    }

    const items: ItemPedidoRespuesta[] = [];
    let totalEnCentavos = 0n;

    for (const item of entrada.items) {
      const producto = productosPorId.get(String(item.productoId));

      if (!producto) {
        throw new Error("No se encontró un producto previamente validado.");
      }

      const stockActualizado = await client.query(
        `UPDATE productos
         SET stock = stock - $1
         WHERE id = $2 AND cooperativa_id = $3 AND stock >= $1
         RETURNING id`,
        [item.cantidad, item.productoId, entrada.cooperativaId],
      );

      if (stockActualizado.rows.length !== 1) {
        throw new ErrorDePedido(
          409,
          `El stock del producto ${item.productoId} cambió durante la operación.`,
        );
      }

      await client.query(
        `INSERT INTO detalle_pedido
           (pedido_id, producto_id, cooperativa_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          pedido.id,
          item.productoId,
          entrada.cooperativaId,
          item.cantidad,
          producto.precio,
        ],
      );

      totalEnCentavos += precioEnCentavos(producto.precio) * BigInt(item.cantidad);
      items.push({
        productoId: numeroSeguro(producto.id),
        cantidad: item.cantidad,
        precioUnitario: Number(producto.precio),
      });
    }

    await client.query("COMMIT");
    transaccionIniciada = false;

    return {
      id: numeroSeguro(pedido.id),
      cooperativaId: numeroSeguro(pedido.cooperativa_id),
      estado: pedido.estado,
      items,
      total: Number(totalEnCentavos) / 100,
      createdAt: pedido.created_at.toISOString(),
    };
  } catch (error) {
    if (transaccionIniciada) {
      try {
        await client.query("ROLLBACK");
      } catch (errorRollback) {
        throw new AggregateError(
          [error, errorRollback],
          "Falló la operación y también el rollback de la transacción.",
        );
      }
    }

    throw error;
  } finally {
    client.release();
  }
}

export async function obtenerPedido(
  pool: Pool,
  pedidoId: number,
): Promise<PedidoRespuesta> {
  const resultado = await pool.query<DetallePedidoRow>(
    `SELECT
       p.id,
       p.cooperativa_id,
       p.estado,
       p.created_at,
       d.producto_id,
       d.cantidad,
       d.precio_unitario
     FROM pedidos AS p
     LEFT JOIN detalle_pedido AS d ON d.pedido_id = p.id
     WHERE p.id = $1
     ORDER BY d.producto_id`,
    [pedidoId],
  );
  const primeraFila = resultado.rows[0];

  if (!primeraFila) {
    throw new ErrorDePedido(404, "El pedido no existe.");
  }

  const items = resultado.rows.flatMap((fila) => {
    if (
      fila.producto_id === null ||
      fila.cantidad === null ||
      fila.precio_unitario === null
    ) {
      return [];
    }

    return [
      {
        productoId: numeroSeguro(fila.producto_id),
        cantidad: fila.cantidad,
        precioUnitario: Number(fila.precio_unitario),
      },
    ];
  });

  const totalEnCentavos = resultado.rows.reduce((total, fila) => {
    if (fila.cantidad === null || fila.precio_unitario === null) {
      return total;
    }

    return total + precioEnCentavos(fila.precio_unitario) * BigInt(fila.cantidad);
  }, 0n);

  return {
    id: numeroSeguro(primeraFila.id),
    cooperativaId: numeroSeguro(primeraFila.cooperativa_id),
    estado: primeraFila.estado,
    items,
    total: Number(totalEnCentavos) / 100,
    createdAt: primeraFila.created_at.toISOString(),
  };
}

export async function cambiarEstadoPedido(
  pool: Pool,
  pedidoId: number,
  cooperativaId: number,
  entrada: CambiarEstadoPedidoEntrada,
): Promise<PedidoRespuesta> {
  const estadoAnterior = entrada.estado === "preparado" ? "recibido" : "preparado";
  const actualizado = await pool.query<PedidoRow>(
    `UPDATE pedidos
     SET estado = $1
     WHERE id = $2 AND cooperativa_id = $3 AND estado = $4
     RETURNING id`,
    [entrada.estado, pedidoId, cooperativaId, estadoAnterior],
  );

  if (actualizado.rows.length === 0) {
    const existente = await pool.query<PedidoCooperativaRow>(
      "SELECT cooperativa_id FROM pedidos WHERE id = $1",
      [pedidoId],
    );
    const pedido = existente.rows[0];

    if (!pedido) {
      throw new ErrorDePedido(404, "El pedido no existe.");
    }

    if (Number(pedido.cooperativa_id) !== cooperativaId) {
      throw new ErrorDePedido(403, "La cooperativa no es dueña del pedido.");
    }

    throw new ErrorDePedido(
      409,
      "La transición de estado no está permitida.",
    );
  }

  return obtenerPedido(pool, pedidoId);
}

function precioEnCentavos(precio: string): bigint {
  const coincidencia = /^(\d+)(?:\.(\d{1,2}))?$/.exec(precio);

  if (!coincidencia) {
    throw new Error("PostgreSQL devolvió un precio con formato inválido.");
  }

  const unidades = BigInt(coincidencia[1]);
  const centavos = BigInt((coincidencia[2] ?? "").padEnd(2, "0"));
  return unidades * 100n + centavos;
}

function numeroSeguro(valor: string): number {
  const numero = Number(valor);

  if (!Number.isSafeInteger(numero)) {
    throw new Error("Un identificador excede el rango seguro de JavaScript.");
  }

  return numero;
}
