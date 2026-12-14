import type { ResultadoValidacion } from "./pedidos-validation.js";

export function validarCooperativaId(
  entrada: unknown,
): ResultadoValidacion<number> {
  if (typeof entrada !== "string" || !/^[1-9]\d*$/.test(entrada)) {
    return {
      valido: false,
      error: "cooperativaId debe ser un entero positivo.",
    };
  }

  const id = Number(entrada);

  if (!Number.isSafeInteger(id)) {
    return {
      valido: false,
      error: "cooperativaId excede el rango permitido.",
    };
  }

  return { valido: true, valor: id };
}
