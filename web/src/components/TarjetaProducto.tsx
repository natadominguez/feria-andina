import type { Producto } from "../types";
import estilos from "./TarjetaProducto.module.css";

interface TarjetaProductoProps {
  producto: Producto;
  cantidadEnCarrito?: number;
  onAgregar?: (producto: Producto) => void;
}

export function TarjetaProducto({
  producto,
  cantidadEnCarrito = 0,
  onAgregar,
}: TarjetaProductoProps) {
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
          {producto.cooperativaNombre && (
            <p className={estilos.cooperativa}>{producto.cooperativaNombre}</p>
          )}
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
        {onAgregar && producto.stock > 0 && (
          <div className={estilos.accionesCompra}>
            {cantidadEnCarrito > 0 && (
              <span>En carrito: {cantidadEnCarrito}</span>
            )}
            <button
              type="button"
              className={estilos.botonAgregar}
              onClick={() => onAgregar(producto)}
              disabled={cantidadEnCarrito >= producto.stock}
            >
              {cantidadEnCarrito >= producto.stock
                ? "Stock completo"
                : "Agregar al carrito"}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
