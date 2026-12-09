import { describe, expect, it } from 'vitest';
import { calcularTotal, type ItemCarrito } from './calcularTotal';

describe('calcularTotal', () => {
  it('devuelve 0 para un carrito vacío', () => {
    expect(calcularTotal([])).toBe(0);
  });

  it('calcula el total de un producto con descuento', () => {
    const items: ItemCarrito[] = [
      { precio: 150, cantidad: 2, descuento: 0.15 },
    ];

    expect(calcularTotal(items)).toBe(255);
  });

  it('lanza un error "Cantidad inválida" si alguna cantidad es negativa', () => {
    const items: ItemCarrito[] = [
      { precio: 100, cantidad: 1 },
      { precio: 50, cantidad: -2 },
    ];

    expect(() => calcularTotal(items)).toThrowError('Cantidad inválida');
  });

  it('suma múltiples productos con y sin descuento y redondea a 2 decimales', () => {
    const items: ItemCarrito[] = [
      { precio: 19.99, cantidad: 3, descuento: 0.15 },
      { precio: 10.5, cantidad: 2 },
    ];

    // 19.99 * 3 * 0.85 = 50.9745; + 21 = 71.9745 -> 71.97
    expect(calcularTotal(items)).toBe(71.97);
  });

  it('maneja correctamente el redondeo de punto flotante a 2 decimales', () => {
    const items: ItemCarrito[] = [
      { precio: 0.1, cantidad: 1 },
      { precio: 0.2, cantidad: 1 },
    ];

    expect(calcularTotal(items)).toBe(0.3);
    expect(calcularTotal([{ precio: 1.005, cantidad: 1 }])).toBe(1.01);
  });

  it('permite cantidad 0 y descuento del 100% (1)', () => {
    const items: ItemCarrito[] = [
      { precio: 200, cantidad: 0 },
      { precio: 350, cantidad: 2, descuento: 1 },
    ];

    expect(calcularTotal(items)).toBe(0);
  });

  it('lanza un error si el descuento está fuera del rango [0, 1]', () => {
    expect(() =>
      calcularTotal([{ precio: 100, cantidad: 1, descuento: -0.1 }]),
    ).toThrowError('Descuento inválido');

    expect(() =>
      calcularTotal([{ precio: 100, cantidad: 1, descuento: 1.2 }]),
    ).toThrowError('Descuento inválido');
  });

  it('lanza un error si el precio es negativo', () => {
    expect(() =>
      calcularTotal([{ precio: -10, cantidad: 1 }]),
    ).toThrowError('Precio inválido');
  });
});
