// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import catalogoReducer from "./catalogoSlice";
import { Catalogo } from "./Catalogo";

function respuestaJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function crearStore() {
  return configureStore({ reducer: { catalogo: catalogoReducer } });
}

describe("Catalogo y pedidos de comprador", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const sesion = {
    token: "token-de-comprador",
    usuario: { rol: "comprador" as const },
  };

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("limita el carrito al stock y confirma el pedido con su total del servidor", async () => {
    const producto = {
      id: 42,
      cooperativaId: 12,
      cooperativaNombre: "Manos de la Quebrada",
      nombre: "Miel",
      precio: 125.25,
      stock: 2,
    };
    fetchMock.mockImplementation(async (_input, init) => {
      if (init?.method === "POST") {
        return respuestaJson({
          id: 104,
          cooperativaId: 12,
          estado: "recibido",
          items: [{ productoId: 42, cantidad: 2, precioUnitario: 125.25 }],
          total: 250.5,
          createdAt: "2026-12-18T12:00:00Z",
        }, 201);
      }

      return respuestaJson([producto]);
    });

    render(
      <Provider store={crearStore()}>
        <Catalogo sesion={sesion} />
      </Provider>,
    );

    await screen.findByRole("heading", { name: "Miel" });
    fireEvent.click(screen.getByRole("button", { name: "Agregar al carrito" }));

    const controles = screen.getByRole("group", { name: "Cantidad de Miel" });
    fireEvent.click(within(controles).getByRole("button", {
      name: "Agregar una unidad de Miel",
    }));

    expect(
      within(controles).getByRole("button", {
        name: "Agregar una unidad de Miel",
      }).hasAttribute("disabled"),
    ).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));

    const confirmacion = await screen.findByText(/Pedido #104 confirmado/);
    expect(confirmacion.textContent).toContain("Pedido #104 confirmado");

    const solicitudPedido = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST",
    );
    expect(solicitudPedido).toBeDefined();
    expect(JSON.parse(String(solicitudPedido?.[1]?.body))).toEqual({
      cooperativaId: 12,
      items: [{ productoId: 42, cantidad: 2 }],
    });
  });

  it("muestra el error de stock y conserva el carrito si el inventario cambió", async () => {
    const producto = {
      id: 42,
      cooperativaId: 12,
      cooperativaNombre: "Manos de la Quebrada",
      nombre: "Miel",
      precio: 100,
      stock: 1,
    };
    fetchMock.mockImplementation(async (_input, init) =>
      init?.method === "POST"
        ? respuestaJson({ error: "Stock insuficiente para el producto 42." }, 409)
        : respuestaJson([producto]),
    );

    render(
      <Provider store={crearStore()}>
        <Catalogo sesion={sesion} />
      </Provider>,
    );

    await screen.findByRole("heading", { name: "Miel" });
    fireEvent.click(screen.getByRole("button", { name: "Agregar al carrito" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));

    const errorPedido = await screen.findByRole("alert");
    expect(errorPedido.textContent).toBe("Stock insuficiente para el producto 42.");
    expect(screen.getByText("En carrito: 1")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Confirmar pedido" }).hasAttribute("disabled"),
    ).toBe(false);
  });

  it("muestra productos de distintas cooperativas y permite buscarlos por nombre", async () => {
    fetchMock.mockImplementation(async () =>
      respuestaJson([
        {
          id: 42,
          cooperativaId: 12,
          cooperativaNombre: "Manos de la Quebrada",
          nombre: "Miel",
          precio: 100,
          stock: 2,
        },
        {
          id: 43,
          cooperativaId: 13,
          cooperativaNombre: "Cooperativa del Valle",
          nombre: "Té",
          precio: 80,
          stock: 3,
        },
      ]),
    );

    render(
      <Provider store={crearStore()}>
        <Catalogo />
      </Provider>,
    );

    await screen.findByRole("heading", { name: "Miel" });
    expect(
      screen.getByRole("heading", { name: "Té" }),
    ).toBeTruthy();
    expect(screen.getByText("Manos de la Quebrada")).toBeTruthy();
    expect(screen.getByText("Cooperativa del Valle")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Buscar productos por nombre"), {
      target: { value: "Miel" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));

    await screen.findByRole("heading", { name: "Té" });
    expect(
      fetchMock.mock.calls.some(
        ([url]) => String(url) === "/api/productos?pagina=1&nombre=Miel",
      ),
    ).toBe(true);
    expect(
      fetchMock.mock.calls.some(
        ([url]) => String(url) === "/api/productos?pagina=1",
      ),
    ).toBe(true);
  });

  it("permite recorrer páginas para llegar a todos los productos", async () => {
    const primeraPagina = Array.from({ length: 20 }, (_, indice) => ({
      id: indice + 1,
      cooperativaId: 12,
      cooperativaNombre: "Manos de la Quebrada",
      nombre: `Producto ${indice + 1}`,
      precio: 100,
      stock: 2,
    }));
    fetchMock.mockImplementation(async (input) => {
      const pagina = new URL(String(input), "http://localhost")
        .searchParams.get("pagina");
      return respuestaJson(
        pagina === "2"
          ? [
              {
                id: 21,
                cooperativaId: 12,
                cooperativaNombre: "Manos de la Quebrada",
                nombre: "Producto 21",
                precio: 100,
                stock: 2,
              },
            ]
          : primeraPagina,
      );
    });

    render(
      <Provider store={crearStore()}>
        <Catalogo />
      </Provider>,
    );

    await screen.findByRole("heading", { name: "Producto 1" });
    fireEvent.click(screen.getByRole("button", { name: "Cargar más productos" }));

    expect(
      await screen.findByRole("heading", { name: "Producto 21" }),
    ).toBeTruthy();
  });

  it("no permite mezclar productos de cooperativas distintas en un pedido", async () => {
    fetchMock.mockResolvedValue(
      respuestaJson([
        {
          id: 42,
          cooperativaId: 12,
          cooperativaNombre: "Manos de la Quebrada",
          nombre: "Miel",
          precio: 100,
          stock: 2,
        },
        {
          id: 43,
          cooperativaId: 13,
          cooperativaNombre: "Cooperativa del Valle",
          nombre: "Té",
          precio: 80,
          stock: 3,
        },
      ]),
    );

    render(
      <Provider store={crearStore()}>
        <Catalogo sesion={sesion} />
      </Provider>,
    );

    await screen.findByRole("heading", { name: "Miel" });
    const botonesAgregar = screen.getAllByRole("button", {
      name: "Agregar al carrito",
    });
    fireEvent.click(botonesAgregar[0]!);
    fireEvent.click(botonesAgregar[1]!);

    expect(screen.getByRole("alert").textContent).toContain(
      "Cada pedido debe incluir productos de una sola cooperativa.",
    );
    expect(screen.queryByText("Té", { selector: "strong" })).toBeNull();
  });
});
