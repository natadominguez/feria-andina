import assert from "node:assert/strict";
import test from "node:test";
import {
  validarCambiarEstadoPedido,
  validarCrearPedido,
  validarPedidoId,
} from "../dist/validations/pedidos-validation.js";

test("acepta un pedido con productos y cantidades positivas", () => {
  const resultado = validarCrearPedido({
    cooperativaId: 15,
    items: [{ productoId: 42, cantidad: 2 }],
  });

  assert.equal(resultado.valido, true);
});

test("rechaza productos repetidos en un pedido", () => {
  const resultado = validarCrearPedido({
    cooperativaId: 15,
    items: [
      { productoId: 42, cantidad: 1 },
      { productoId: 42, cantidad: 2 },
    ],
  });

  assert.equal(resultado.valido, false);
});

test("rechaza estados que no pertenecen al contrato", () => {
  const resultado = validarCambiarEstadoPedido({ estado: "recibido" });

  assert.equal(resultado.valido, false);
});

test("solo acepta IDs de pedido enteros positivos", () => {
  assert.equal(validarPedidoId("8").valido, true);
  assert.equal(validarPedidoId("0").valido, false);
  assert.equal(validarPedidoId("1.5").valido, false);
});
