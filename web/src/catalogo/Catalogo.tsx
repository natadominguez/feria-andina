import { useEffect } from "react";
import { TarjetaProducto } from "../components/TarjetaProducto";
import { useAppDispatch, useAppSelector } from "../hooks";
import { cargarProductos } from "./catalogoSlice";
import estilos from "./Catalogo.module.css";

interface CatalogoProps {
  cooperativaId: string;
}

export function Catalogo({ cooperativaId }: CatalogoProps) {
  const dispatch = useAppDispatch();
  const { productos, estado } = useAppSelector((state) => state.catalogo);

  useEffect(() => {
    void dispatch(cargarProductos(cooperativaId));
  }, [cooperativaId, dispatch]);

  if (estado === "cargando") {
    return <p className={estilos.mensaje}>Cargando productos...</p>;
  }

  if (estado === "error") {
    return (
      <p className={estilos.mensaje} role="alert">
        No se pudieron cargar los productos.
      </p>
    );
  }

  if (productos.length === 0) {
    return <p className={estilos.mensaje}>No hay productos disponibles.</p>;
  }

  return (
    <section className={estilos.catalogo} aria-label="Catálogo de productos">
      {productos.map((producto) => (
        <TarjetaProducto key={producto.id} producto={producto} />
      ))}
    </section>
  );
}
