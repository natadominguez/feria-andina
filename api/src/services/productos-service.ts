import type { Pool, QueryResultRow } from "pg";
import type { ProductoCatalogo } from "../types/productos.js";

const PRODUCTOS_POR_PAGINA = 20;

interface ProductoRow extends QueryResultRow {
  id: string | number;
  cooperativaId: string | number;
  cooperativaNombre: string;
  nombre: string;
  descripcion: string | null;
  precio: string;
  stock: number;
}

export async function listarProductos(
  pool: Pool,
  cooperativaId: number | undefined,
  pagina: number,
  nombre: string | undefined,
): Promise<ProductoCatalogo[]> {
  const condiciones = ["p.activo = TRUE"];
  const parametros: (number | string)[] = [];

  if (cooperativaId !== undefined) {
    parametros.push(cooperativaId);
    condiciones.push(`p.cooperativa_id = $${parametros.length}`);
  }

  if (nombre !== undefined) {
    parametros.push(nombre);
    condiciones.push(
      `POSITION(LOWER($${parametros.length}) IN LOWER(p.nombre)) > 0`,
    );
  }

  const indiceLimite = parametros.push(PRODUCTOS_POR_PAGINA);
  parametros.push((pagina - 1) * PRODUCTOS_POR_PAGINA);

  const resultado = await pool.query<ProductoRow>(
    `SELECT p.id, p.cooperativa_id AS "cooperativaId",
            c.nombre AS "cooperativaNombre",
            p.nombre, p.descripcion, p.precio, p.stock
     FROM productos AS p
     JOIN cooperativas AS c ON c.id = p.cooperativa_id
     WHERE ${condiciones.join(" AND ")}
     ORDER BY p.nombre, p.id
     LIMIT $${indiceLimite} OFFSET $${parametros.length}`,
    parametros,
  );

  return resultado.rows.map((producto) => ({
    id: numeroSeguro(producto.id),
    cooperativaId: numeroSeguro(producto.cooperativaId),
    cooperativaNombre: producto.cooperativaNombre,
    nombre: producto.nombre,
    ...(producto.descripcion === null
      ? {}
      : { descripcion: producto.descripcion }),
    precio: Number(producto.precio),
    stock: producto.stock,
  }));
}

function numeroSeguro(valor: string | number): number {
  const numero = Number(valor);

  if (!Number.isSafeInteger(numero)) {
    throw new Error("Un identificador excede el rango seguro de JavaScript.");
  }

  return numero;
}
