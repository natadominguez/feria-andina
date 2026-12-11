import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { Producto } from "../types";

type EstadoCatalogo = "inicial" | "cargando" | "listo" | "error";

interface EstadoCatalogoState {
  productos: Producto[];
  estado: EstadoCatalogo;
}

const estadoInicial: EstadoCatalogoState = {
  productos: [],
  estado: "inicial",
};

export const cargarProductos = createAsyncThunk<
  Producto[],
  string,
  { rejectValue: string }
>("catalogo/cargarProductos", async (cooperativaId, { rejectWithValue }) => {
  const parametros = new URLSearchParams({ cooperativaId });
  const respuesta = await fetch(`/api/productos?${parametros.toString()}`);

  if (!respuesta.ok) {
    return rejectWithValue("No se pudieron cargar los productos.");
  }

  return (await respuesta.json()) as Producto[];
});

const catalogoSlice = createSlice({
  name: "catalogo",
  initialState: estadoInicial,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(cargarProductos.pending, (state) => {
        state.estado = "cargando";
      })
      .addCase(cargarProductos.fulfilled, (state, action) => {
        state.productos = action.payload;
        state.estado = "listo";
      })
      .addCase(cargarProductos.rejected, (state) => {
        state.estado = "error";
      });
  },
});

export default catalogoSlice.reducer;
