// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Producto } from "../types";
import { TarjetaProducto } from "./TarjetaProducto";

afterEach(cleanup);

describe("TarjetaProducto", () => {
  it("muestra nombre, precio en pesos y stock disponible", () => {
    const producto: Producto = {
      id: 1,
      nombre: "Miel",
      precio: 1500,
      stock: 4,
    };

    render(<TarjetaProducto producto={producto} />);

    expect(screen.getByRole("heading", { name: "Miel" }).textContent).toBe(
      "Miel",
    );
    expect(screen.getByText(/1\.500/).textContent).toMatch(/\$.*1\.500/);
    expect(screen.getByText("Stock: 4").textContent).toBe("Stock: 4");
  });

  it("muestra Sin stock cuando el stock es cero", () => {
    const producto: Producto = {
      id: 2,
      nombre: "Té",
      precio: 800,
      stock: 0,
    };

    render(<TarjetaProducto producto={producto} />);

    expect(screen.getByText("Sin stock").getAttribute("role")).toBe("status");
  });
});
