interface ParametrosProductos {
  cooperativaId: number;
  pagina: number;
}

type ResultadoValidacion =
  | { valido: true; valor: ParametrosProductos }
  | { valido: false; error: string };

export function validarParametrosProductos(
  entrada: unknown,
): ResultadoValidacion {
  if (typeof entrada !== "object" || entrada === null || Array.isArray(entrada)) {
    return { valido: false, error: "Los parámetros de consulta son inválidos." };
  }

  const parametros = entrada as Record<string, unknown>;
  const cooperativaId = validarEnteroPositivo(parametros.cooperativaId);

  if (cooperativaId === null) {
    return {
      valido: false,
      error: "cooperativaId debe ser un entero positivo.",
    };
  }

  const paginaEntrada = parametros.pagina === undefined ? "1" : parametros.pagina;
  const pagina = validarEnteroPositivo(paginaEntrada);

  if (pagina === null) {
    return { valido: false, error: "pagina debe ser un entero positivo." };
  }

  if (pagina > Math.floor(Number.MAX_SAFE_INTEGER / 20) + 1) {
    return { valido: false, error: "pagina excede el rango permitido." };
  }

  return { valido: true, valor: { cooperativaId, pagina } };
}

function validarEnteroPositivo(entrada: unknown): number | null {
  if (typeof entrada !== "string" || !/^[1-9]\d*$/.test(entrada)) {
    return null;
  }

  const numero = Number(entrada);
  return Number.isSafeInteger(numero) ? numero : null;
}
