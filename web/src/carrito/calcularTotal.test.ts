import { describe, expect, it } from "vitest";
import { calcularTotal } from "./calcularTotal";

describe("calcularTotal", () => {
  it("devuelve cero para un carrito vacío", () => {
    expect(calcularTotal([])).toBe(0);
  });

  it("devuelve cero si la cantidad es cero", () => {
    expect(calcularTotal([{ precio: 100, cantidad: 0 }])).toBe(0);
  });

  it("aplica el descuento al precio de cada producto", () => {
    expect(calcularTotal([{ precio: 100, cantidad: 2, descuento: 0.25 }])).toBe(150);
  });

  it("maneja los límites del descuento", () => {
    expect(
      calcularTotal([
        { precio: 10, cantidad: 1, descuento: 0 },
        { precio: 10, cantidad: 1, descuento: 1 },
      ]),
    ).toBe(10);
  });

  it("redondea correctamente un total en medio centavo", () => {
    expect(calcularTotal([{ precio: 1.005, cantidad: 1 }])).toBe(1.01);
  });

  it("lanza un error si la cantidad es negativa", () => {
    expect(() => calcularTotal([{ precio: 100, cantidad: -1 }])).toThrowError(
      "Cantidad inválida",
    );
  });
});
