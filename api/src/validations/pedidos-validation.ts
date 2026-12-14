import type {
  CambiarEstadoPedidoEntrada,
  CrearPedidoEntrada,
} from "../types/pedidos.js";

export type ResultadoValidacion<T> =
  | { valido: true; valor: T }
  | { valido: false; error: string };

export function validarCrearPedido(
  entrada: unknown,
): ResultadoValidacion<CrearPedidoEntrada> {
  if (!esObjeto(entrada) || !tieneSoloClaves(entrada, ["cooperativaId", "items"])) {
    return { valido: false, error: "El body del pedido no tiene el formato esperado." };
  }

  if (!esIdPositivo(entrada.cooperativaId)) {
    return { valido: false, error: "cooperativaId debe ser un entero positivo." };
  }

  if (!Array.isArray(entrada.items) || entrada.items.length === 0) {
    return { valido: false, error: "items debe contener al menos un producto." };
  }

  const items: CrearPedidoEntrada["items"] = [];
  const productosIncluidos = new Set<number>();

  for (const item of entrada.items) {
    if (!esObjeto(item) || !tieneSoloClaves(item, ["productoId", "cantidad"])) {
      return { valido: false, error: "Cada item debe incluir solo productoId y cantidad." };
    }

    if (!esIdPositivo(item.productoId)) {
      return { valido: false, error: "productoId debe ser un entero positivo." };
    }

    if (!esIdPositivo(item.cantidad)) {
      return { valido: false, error: "cantidad debe ser un entero positivo." };
    }

    if (productosIncluidos.has(item.productoId)) {
      return { valido: false, error: "No se puede repetir un producto en el pedido." };
    }

    productosIncluidos.add(item.productoId);
    items.push({ productoId: item.productoId, cantidad: item.cantidad });
  }

  return {
    valido: true,
    valor: { cooperativaId: entrada.cooperativaId, items },
  };
}

export function validarCambiarEstadoPedido(
  entrada: unknown,
): ResultadoValidacion<CambiarEstadoPedidoEntrada> {
  if (!esObjeto(entrada) || !tieneSoloClaves(entrada, ["estado"])) {
    return { valido: false, error: "El body debe contener únicamente estado." };
  }

  if (entrada.estado !== "preparado" && entrada.estado !== "entregado") {
    return { valido: false, error: "estado debe ser preparado o entregado." };
  }

  return { valido: true, valor: { estado: entrada.estado } };
}

export function validarPedidoId(
  entrada: unknown,
): ResultadoValidacion<number> {
  if (typeof entrada !== "string" || !/^[1-9]\d*$/.test(entrada)) {
    return { valido: false, error: "pedidoId debe ser un entero positivo." };
  }

  const id = Number(entrada);

  if (!Number.isSafeInteger(id)) {
    return { valido: false, error: "pedidoId excede el rango permitido." };
  }

  return { valido: true, valor: id };
}

function esObjeto(entrada: unknown): entrada is Record<string, unknown> {
  return typeof entrada === "object" && entrada !== null && !Array.isArray(entrada);
}

function tieneSoloClaves(
  entrada: Record<string, unknown>,
  clavesPermitidas: string[],
): boolean {
  const claves = Object.keys(entrada);
  return (
    clavesPermitidas.every((clave) => Object.hasOwn(entrada, clave)) &&
    claves.every((clave) => clavesPermitidas.includes(clave))
  );
}

function esIdPositivo(entrada: unknown): entrada is number {
  return Number.isSafeInteger(entrada) && typeof entrada === "number" && entrada > 0;
}
