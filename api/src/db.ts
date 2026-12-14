import { Pool } from "pg";

export function crearPool(): Pool {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("Falta configurar DATABASE_URL para conectar con PostgreSQL.");
  }

  return new Pool({ connectionString });
}
