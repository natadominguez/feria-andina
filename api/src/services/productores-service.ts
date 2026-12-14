import type { Pool, QueryResultRow } from "pg";
import type { ProductorRespuesta } from "../types/productores.js";

interface CooperativaRow extends QueryResultRow {
  id: string;
}

interface ProductorRow extends QueryResultRow {
  id: string;
  cooperativa_id: string;
  nombre: string;
  apellido: string;
  telefono: string | null;
  localidad: string | null;
  activo: boolean;
  created_at: Date;
}

export class ErrorDeCooperativa extends Error {
  constructor(
    public readonly status: 404,
    message: string,
  ) {
    super(message);
    this.name = "ErrorDeCooperativa";
  }
}

export async function listarProductores(
  pool: Pool,
  cooperativaId: number,
): Promise<ProductorRespuesta[]> {
  const cooperativa = await pool.query<CooperativaRow>(
    "SELECT id FROM cooperativas WHERE id = $1",
    [cooperativaId],
  );

  if (cooperativa.rows.length === 0) {
    throw new ErrorDeCooperativa(404, "La cooperativa no existe.");
  }

  const resultado = await pool.query<ProductorRow>(
    `SELECT id, cooperativa_id, nombre, apellido, telefono, localidad, activo, created_at
     FROM productores
     WHERE cooperativa_id = $1
     ORDER BY apellido, nombre, id`,
    [cooperativaId],
  );

  return resultado.rows.map((productor) => ({
    id: numeroSeguro(productor.id),
    cooperativaId: numeroSeguro(productor.cooperativa_id),
    nombre: productor.nombre,
    apellido: productor.apellido,
    telefono: productor.telefono,
    localidad: productor.localidad,
    activo: productor.activo,
    createdAt: productor.created_at.toISOString(),
  }));
}

function numeroSeguro(valor: string): number {
  const numero = Number(valor);

  if (!Number.isSafeInteger(numero)) {
    throw new Error("Un identificador excede el rango seguro de JavaScript.");
  }

  return numero;
}
