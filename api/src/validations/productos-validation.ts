import type {
  ActualizarProductoEntrada,
  CrearProductoEntrada,
} from "../types/productos.js";

interface ParametrosProductos {
  cooperativaId?: number;
  pagina: number;
  nombre?: string;
}

export type ResultadoValidacion<T> =
  | { valido: true; valor: T }
  | { valido: false; error: string };

export function validarParametrosProductos(
  entrada: unknown,
): ResultadoValidacion<ParametrosProductos> {
  if (typeof entrada !== "object" || entrada === null || Array.isArray(entrada)) {
    return { valido: false, error: "Los parámetros de consulta son inválidos." };
  }

  const parametros = entrada as Record<string, unknown>;
  let cooperativaId: number | undefined;
  if (parametros.cooperativaId !== undefined) {
    const idValidado = validarEnteroPositivo(parametros.cooperativaId);
    if (idValidado === null) {
      return {
        valido: false,
        error: "cooperativaId debe ser un entero positivo.",
      };
    }
    cooperativaId = idValidado;
  }

  const paginaEntrada = parametros.pagina === undefined ? "1" : parametros.pagina;
  const pagina = validarEnteroPositivo(paginaEntrada);

  if (pagina === null) {
    return { valido: false, error: "pagina debe ser un entero positivo." };
  }

  if (pagina > Math.floor(Number.MAX_SAFE_INTEGER / 20) + 1) {
    return { valido: false, error: "pagina excede el rango permitido." };
  }

  let nombre: string | undefined;

  if (parametros.nombre !== undefined) {
    if (typeof parametros.nombre !== "string") {
      return { valido: false, error: "nombre debe ser texto de hasta 150 caracteres." };
    }

    const nombreNormalizado = parametros.nombre.trim();

    if (nombreNormalizado.length > 150) {
      return { valido: false, error: "nombre debe ser texto de hasta 150 caracteres." };
    }

    if (nombreNormalizado.length > 0) {
      nombre = nombreNormalizado;
    }
  }

  const valor: ParametrosProductos = { pagina };
  if (cooperativaId !== undefined) {
    valor.cooperativaId = cooperativaId;
  }
  if (nombre !== undefined) {
    valor.nombre = nombre;
  }

  return { valido: true, valor };
}

export function validarCrearProducto(
  entrada: unknown,
): ResultadoValidacion<CrearProductoEntrada> {
  if (
    !esObjeto(entrada) ||
    !tieneSoloClaves(entrada, ["nombre", "descripcion", "precio", "stock"])
  ) {
    return { valido: false, error: "El body del producto no tiene el formato esperado." };
  }

  const nombre = validarNombre(entrada.nombre);

  if (nombre === null) {
    return { valido: false, error: "nombre debe tener entre 1 y 150 caracteres." };
  }

  const precio = validarPrecio(entrada.precio);

  if (precio === null) {
    return {
      valido: false,
      error: "precio debe ser un número no negativo con hasta dos decimales.",
    };
  }

  const stock = validarStock(entrada.stock);

  if (stock === null) {
    return {
      valido: false,
      error: "stock debe ser un entero entre 0 y 2147483647.",
    };
  }

  const descripcion = validarDescripcion(entrada, true);

  if (!descripcion.valido) {
    return descripcion;
  }

  return {
    valido: true,
    valor: {
      nombre,
      ...(descripcion.incluida ? { descripcion: descripcion.valor } : {}),
      precio,
      stock,
    },
  };
}

export function validarActualizarProducto(
  entrada: unknown,
): ResultadoValidacion<ActualizarProductoEntrada> {
  if (
    !esObjeto(entrada) ||
    !tieneSoloClaves(entrada, ["nombre", "descripcion", "precio", "stock"]) ||
    Object.keys(entrada).length === 0
  ) {
    return {
      valido: false,
      error: "El body debe incluir al menos un campo válido del producto.",
    };
  }

  const valor: ActualizarProductoEntrada = {};

  if (Object.hasOwn(entrada, "nombre")) {
    const nombre = validarNombre(entrada.nombre);

    if (nombre === null) {
      return { valido: false, error: "nombre debe tener entre 1 y 150 caracteres." };
    }

    valor.nombre = nombre;
  }

  if (Object.hasOwn(entrada, "precio")) {
    const precio = validarPrecio(entrada.precio);

    if (precio === null) {
      return {
        valido: false,
        error: "precio debe ser un número no negativo con hasta dos decimales.",
      };
    }

    valor.precio = precio;
  }

  if (Object.hasOwn(entrada, "stock")) {
    const stock = validarStock(entrada.stock);

    if (stock === null) {
      return {
        valido: false,
        error: "stock debe ser un entero entre 0 y 2147483647.",
      };
    }

    valor.stock = stock;
  }

  if (Object.hasOwn(entrada, "descripcion")) {
    const descripcion = validarDescripcion(entrada, true);

    if (!descripcion.valido || !descripcion.incluida) {
      return {
        valido: false,
        error: descripcion.valido
          ? "descripcion debe ser texto o null."
          : descripcion.error,
      };
    }

    valor.descripcion = descripcion.valor;
  }

  return { valido: true, valor };
}

export function validarProductoId(
  entrada: unknown,
): ResultadoValidacion<number> {
  if (typeof entrada !== "string" || !/^[1-9]\d*$/.test(entrada)) {
    return { valido: false, error: "productoId debe ser un entero positivo." };
  }

  const id = Number(entrada);

  if (!Number.isSafeInteger(id)) {
    return { valido: false, error: "productoId excede el rango permitido." };
  }

  return { valido: true, valor: id };
}

function validarEnteroPositivo(entrada: unknown): number | null {
  if (typeof entrada !== "string" || !/^[1-9]\d*$/.test(entrada)) {
    return null;
  }

  const numero = Number(entrada);
  return Number.isSafeInteger(numero) ? numero : null;
}

function validarNombre(entrada: unknown): string | null {
  if (typeof entrada !== "string") {
    return null;
  }

  const nombre = entrada.trim();
  return nombre.length >= 1 && nombre.length <= 150 ? nombre : null;
}

function validarPrecio(entrada: unknown): number | null {
  if (
    typeof entrada !== "number" ||
    !Number.isFinite(entrada) ||
    entrada < 0 ||
    entrada > 9_999_999_999.99 ||
    Math.abs(entrada * 100 - Math.round(entrada * 100)) >= 1e-8
  ) {
    return null;
  }

  return entrada;
}

function validarStock(entrada: unknown): number | null {
  return Number.isInteger(entrada) && typeof entrada === "number" &&
    entrada >= 0 && entrada <= 2_147_483_647
    ? entrada
    : null;
}

function validarDescripcion(
  entrada: Record<string, unknown>,
  permitirNula: boolean,
):
  | { valido: true; incluida: false }
  | { valido: true; incluida: true; valor: string | null }
  | { valido: false; error: string } {
  if (!Object.hasOwn(entrada, "descripcion")) {
    return { valido: true, incluida: false };
  }

  const descripcion = entrada.descripcion;

  if (descripcion === null && permitirNula) {
    return { valido: true, incluida: true, valor: null };
  }

  if (typeof descripcion !== "string" || descripcion.length > 5000) {
    return {
      valido: false,
      error: "descripcion debe ser texto de hasta 5000 caracteres.",
    };
  }

  return { valido: true, incluida: true, valor: descripcion.trim() };
}

function esObjeto(entrada: unknown): entrada is Record<string, unknown> {
  return typeof entrada === "object" && entrada !== null && !Array.isArray(entrada);
}

function tieneSoloClaves(
  entrada: Record<string, unknown>,
  clavesPermitidas: string[],
): boolean {
  const claves = Object.keys(entrada);
  return claves.every((clave) => clavesPermitidas.includes(clave));
}
