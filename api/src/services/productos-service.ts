import type { Pool, QueryResultRow } from "pg";
import type { ProductoRespuesta } from "../types/productos.js";

const PRODUCTOS_POR_PAGINA = 20;

interface ProductoRow extends QueryResultRow {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: string;
  stock: number;
}

export async function listarProductos(
  pool: Pool,
  cooperativaId: number,
  pagina: number,
): Promise<ProductoRespuesta[]> {
  const resultado = await pool.query<ProductoRow>(
    `SELECT id, nombre, descripcion, precio, stock
     FROM productos
     WHERE cooperativa_id = $1 AND activo = TRUE
     ORDER BY nombre, id
     LIMIT $2 OFFSET $3`,
    [cooperativaId, PRODUCTOS_POR_PAGINA, (pagina - 1) * PRODUCTOS_POR_PAGINA],
  );

  return resultado.rows.map((producto) => ({
    id: numeroSeguro(producto.id),
    nombre: producto.nombre,
    ...(producto.descripcion === null
      ? {}
      : { descripcion: producto.descripcion }),
    precio: Number(producto.precio),
    stock: producto.stock,
  }));
}

function numeroSeguro(valor: string): number {
  const numero = Number(valor);

  if (!Number.isSafeInteger(numero)) {
    throw new Error("Un identificador excede el rango seguro de JavaScript.");
  }

  return numero;
}
