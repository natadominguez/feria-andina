// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import catalogoReducer from "./catalogo/catalogoSlice";

function respuestaJson(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderApp() {
  const store = configureStore({ reducer: { catalogo: catalogoReducer } });
  return render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
}

describe("App", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("muestra la portada y ofrece accesos al catálogo y a las cooperativas", () => {
    fetchMock.mockResolvedValue(respuestaJson([]));
    renderApp();

    expect(
      screen.getByRole("heading", {
        name: "Productos de la Quebrada, hechos en comunidad.",
      }),
    ).toBeTruthy();
    expect(screen.getByText("Quebrada de Humahuaca · Jujuy")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Explorar la feria/ }).getAttribute("href"),
    ).toBe("#catalogo");

    fireEvent.click(
      screen.getByRole("button", { name: /Soy parte de una cooperativa/ }),
    );

    expect(
      screen.getByRole("heading", { name: "Iniciar sesión" }),
    ).toBeTruthy();
  });

  it("registra una cooperativa y permite crear productos propios", async () => {
    let productos: Array<{
      id: number;
      nombre: string;
      descripcion?: string;
      precio: number;
      stock: number;
      activo: boolean;
    }> = [];
    const sesion = {
      token: "sesion-demo",
      tipo: "Bearer",
      expiraEnSegundos: 86400,
      usuario: {
        id: 8,
        nombre: "Manos de la Quebrada",
        correo: "coop@feria.test",
        rol: "cooperativa",
        cooperativaId: 15,
      },
    };

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/autenticacion/registro")) {
        return respuestaJson(sesion, 201);
      }

      if (url.endsWith("/cooperativas/ventas")) {
        return respuestaJson({
          ventasPorProducto: [
            {
              productoId: 42,
              nombre: "Cosecha de prueba",
              unidades: 4,
              total: 2501,
            },
          ],
          ventasPorMes: [
            { mes: "2026-01", unidades: 4, total: 2501 },
          ],
        });
      }

      if (method === "POST") {
        productos = [
          {
            id: 42,
            nombre: "Miel",
            descripcion: "Miel de la quebrada",
            precio: 1250.5,
            stock: 6,
            activo: true,
          },
        ];
        return respuestaJson(productos[0], 201);
      }

      return respuestaJson(productos);
    });

    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    fireEvent.change(screen.getByLabelText("Nombre de la cooperativa"), {
      target: { value: "Manos de la Quebrada" },
    });
    fireEvent.change(screen.getByLabelText("Correo electrónico"), {
      target: { value: "coop@feria.test" },
    });
    fireEvent.change(screen.getByLabelText("Contraseña"), {
      target: { value: "clave-segura-123" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Crear cuenta" }).at(-1)!);

    expect(
      await screen.findByRole("heading", { name: "Mis productos" }),
    ).toBeTruthy();
    expect(
      await screen.findByRole("heading", { name: "Ventas por producto" }),
    ).toBeTruthy();
    expect(
      await screen.findByRole("row", { name: /Cosecha de prueba/ }),
    ).toBeTruthy();
    expect(await screen.findByText(/enero de 2026/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Nombre", { selector: "input" }), {
      target: { value: "Miel" },
    });
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "Miel de la quebrada" },
    });
    fireEvent.change(screen.getByLabelText("Precio"), {
      target: { value: "1250.50" },
    });
    fireEvent.change(screen.getByLabelText("Stock"), {
      target: { value: "6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Agregar producto" }));

    expect(await screen.findByRole("heading", { name: "Miel" })).toBeTruthy();
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith("/cooperativas/productos") &&
            init?.method === "POST",
        ),
      ).toBe(true);
    });
    expect(screen.getByRole("status").textContent).toBe("Producto creado.");
  });
});
