import type { Pool, QueryResultRow } from "pg";
import type {
  ActualizarProductoEntrada,
  CrearProductoEntrada,
  ProductoGestion,
} from "../types/productos.js";

interface ProductoGestionRow extends QueryResultRow {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: string;
  stock: number;
  activo: boolean;
}

export class ErrorDeProducto extends Error {
  constructor(
    public readonly status: 404,
    message: string,
  ) {
    super(message);
    this.name = "ErrorDeProducto";
  }
}

export async function listarProductosDeCooperativa(
  pool: Pool,
  cooperativaId: number,
): Promise<ProductoGestion[]> {
  const resultado = await pool.query<ProductoGestionRow>(
    `SELECT id, nombre, descripcion, precio, stock, activo
     FROM productos
     WHERE cooperativa_id = $1
     ORDER BY activo DESC, nombre, id`,
    [cooperativaId],
  );

  return resultado.rows.map(convertirProducto);
}

export async function crearProducto(
  pool: Pool,
  cooperativaId: number,
  entrada: CrearProductoEntrada,
): Promise<ProductoGestion> {
  const resultado = await pool.query<ProductoGestionRow>(
    `INSERT INTO productos (cooperativa_id, nombre, descripcion, precio, stock)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, nombre, descripcion, precio, stock, activo`,
    [
      cooperativaId,
      entrada.nombre,
      entrada.descripcion ?? null,
      entrada.precio,
      entrada.stock,
    ],
  );
  const producto = resultado.rows[0];

  if (!producto) {
    throw new Error("PostgreSQL no devolvió el producto recién creado.");
  }

  return convertirProducto(producto);
}

export async function actualizarProducto(
  pool: Pool,
  cooperativaId: number,
  productoId: number,
  entrada: ActualizarProductoEntrada,
): Promise<ProductoGestion> {
  const valores: unknown[] = [productoId, cooperativaId];
  const cambios: string[] = [];

  if (entrada.nombre !== undefined) {
    valores.push(entrada.nombre);
    cambios.push(`nombre = $${valores.length}`);
  }

  if (Object.hasOwn(entrada, "descripcion")) {
    valores.push(entrada.descripcion ?? null);
    cambios.push(`descripcion = $${valores.length}`);
  }

  if (entrada.precio !== undefined) {
    valores.push(entrada.precio);
    cambios.push(`precio = $${valores.length}`);
  }

  if (entrada.stock !== undefined) {
    valores.push(entrada.stock);
    cambios.push(`stock = $${valores.length}`);
  }

  const resultado = await pool.query<ProductoGestionRow>(
    `UPDATE productos
     SET ${cambios.join(", ")}
     WHERE id = $1 AND cooperativa_id = $2
     RETURNING id, nombre, descripcion, precio, stock, activo`,
    valores,
  );
  const producto = resultado.rows[0];

  if (!producto) {
    throw new ErrorDeProducto(404, "El producto no existe en esta cooperativa.");
  }

  return convertirProducto(producto);
}

export async function desactivarProducto(
  pool: Pool,
  cooperativaId: number,
  productoId: number,
): Promise<void> {
  const resultado = await pool.query(
    `UPDATE productos
     SET activo = FALSE
     WHERE id = $1 AND cooperativa_id = $2 AND activo = TRUE
     RETURNING id`,
    [productoId, cooperativaId],
  );

  if (resultado.rows.length === 0) {
    throw new ErrorDeProducto(404, "El producto no existe en esta cooperativa.");
  }
}

function convertirProducto(producto: ProductoGestionRow): ProductoGestion {
  const id = Number(producto.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error("PostgreSQL devolvió un identificador de producto inválido.");
  }

  return {
    id,
    nombre: producto.nombre,
    ...(producto.descripcion === null
      ? {}
      : { descripcion: producto.descripcion }),
    precio: Number(producto.precio),
    stock: producto.stock,
    activo: producto.activo,
  };
}
