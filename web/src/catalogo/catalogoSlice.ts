import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { Producto } from "../types";

const PRODUCTOS_POR_PAGINA = 20;

type EstadoCatalogo = "inicial" | "cargando" | "listo" | "error";

interface EstadoCatalogoState {
  productos: Producto[];
  estado: EstadoCatalogo;
  hayMasProductos: boolean;
}

interface ParametrosCatalogo {
  nombre: string;
  pagina: number;
}

const estadoInicial: EstadoCatalogoState = {
  productos: [],
  estado: "inicial",
  hayMasProductos: false,
};

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esProductoCatalogo(valor: unknown): valor is Producto {
  return (
    esObjeto(valor) &&
    typeof valor.id === "number" &&
    Number.isSafeInteger(valor.id) &&
    valor.id > 0 &&
    typeof valor.cooperativaId === "number" &&
    Number.isSafeInteger(valor.cooperativaId) &&
    valor.cooperativaId > 0 &&
    typeof valor.cooperativaNombre === "string" &&
    typeof valor.nombre === "string" &&
    (typeof valor.descripcion === "string" || valor.descripcion === undefined) &&
    typeof valor.precio === "number" &&
    Number.isFinite(valor.precio) &&
    valor.precio >= 0 &&
    typeof valor.stock === "number" &&
    Number.isSafeInteger(valor.stock) &&
    valor.stock >= 0
  );
}

function esListaProductos(valor: unknown): valor is Producto[] {
  return Array.isArray(valor) && valor.every(esProductoCatalogo);
}

export const cargarProductos = createAsyncThunk<
  Producto[],
  ParametrosCatalogo,
  { rejectValue: string }
>(
  "catalogo/cargarProductos",
  async ({ nombre, pagina }, { rejectWithValue }) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    if (nombre.trim()) {
      parametros.set("nombre", nombre.trim());
    }

    const respuesta = await fetch(`/api/productos?${parametros.toString()}`);

    if (!respuesta.ok) {
      return rejectWithValue("No se pudieron cargar los productos.");
    }

    const productos: unknown = await respuesta.json();
    if (!esListaProductos(productos)) {
      return rejectWithValue("La API devolvió una lista de productos inválida.");
    }

    return productos;
  },
);

const catalogoSlice = createSlice({
  name: "catalogo",
  initialState: estadoInicial,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(cargarProductos.pending, (state, action) => {
        if (action.meta.arg.pagina === 1) {
          state.productos = [];
          state.hayMasProductos = false;
        }
        state.estado = "cargando";
      })
      .addCase(cargarProductos.fulfilled, (state, action) => {
        state.productos =
          action.meta.arg.pagina === 1
            ? action.payload
            : [...state.productos, ...action.payload];
        state.estado = "listo";
        state.hayMasProductos = action.payload.length === PRODUCTOS_POR_PAGINA;
      })
      .addCase(cargarProductos.rejected, (state) => {
        state.estado = "error";
      });
  },
});

export default catalogoSlice.reducer;
