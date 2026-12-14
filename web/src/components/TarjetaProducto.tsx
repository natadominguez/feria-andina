import type { Producto } from "../types";
import estilos from "./TarjetaProducto.module.css";

interface TarjetaProductoProps {
  producto: Producto;
}

export function TarjetaProducto({ producto }: TarjetaProductoProps) {
  return (
    <article className={estilos.tarjeta}>
      {producto.imagenUrl && (
        <img
          className={estilos.imagen}
          src={producto.imagenUrl}
          alt={producto.nombre}
        />
      )}
      <div className={estilos.detalle}>
        <h2 className={estilos.nombre}>{producto.nombre}</h2>
        {producto.descripcion && <p>{producto.descripcion}</p>}
        <p className={estilos.precio}>
          {producto.precio.toLocaleString("es-AR", {
            style: "currency",
            currency: "ARS",
          })}
        </p>
        {producto.stock === 0 ? (
          <p className={estilos.sinStock} role="status">
            Sin stock
          </p>
        ) : (
          <p className={estilos.stock}>Stock: {producto.stock}</p>
        )}
      </div>
    </article>
  );
}
