import { useEffect, useState, type FormEvent } from "react";
import { TarjetaProducto } from "../components/TarjetaProducto";
import { useAppDispatch, useAppSelector } from "../hooks";
import { calcularTotal } from "../carrito/calcularTotal";
import type { Producto } from "../types";
import { cargarProductos } from "./catalogoSlice";
import estilos from "./Catalogo.module.css";

interface SesionComprador {
  token: string;
  usuario: {
    rol: "comprador" | "cooperativa";
  };
}

interface CatalogoProps {
  sesion?: SesionComprador;
}

interface LineaCarrito {
  producto: Producto;
  cantidad: number;
}

interface PedidoConfirmado {
  id: number;
  total: number;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esPedidoConfirmado(valor: unknown): valor is PedidoConfirmado {
  return (
    esObjeto(valor) &&
    typeof valor.id === "number" &&
    Number.isSafeInteger(valor.id) &&
    valor.id > 0 &&
    typeof valor.total === "number" &&
    Number.isFinite(valor.total) &&
    valor.total >= 0 &&
    valor.estado === "recibido"
  );
}

function formatearPrecio(precio: number): string {
  return precio.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
  });
}

async function obtenerMensajeError(response: Response): Promise<string> {
  try {
    const cuerpo: unknown = await response.json();

    if (esObjeto(cuerpo) && typeof cuerpo.error === "string") {
      return cuerpo.error;
    }
  } catch {
    return `No se pudo confirmar el pedido (HTTP ${response.status}).`;
  }

  return `No se pudo confirmar el pedido (HTTP ${response.status}).`;
}

function mensajeDeError(error: unknown): string {
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

export function Catalogo({ sesion }: CatalogoProps) {
  const dispatch = useAppDispatch();
  const { productos, estado, hayMasProductos } = useAppSelector(
    (state) => state.catalogo,
  );
  const [nombre, setNombre] = useState("");
  const [busquedaAplicada, setBusquedaAplicada] = useState("");
  const [pagina, setPagina] = useState(1);
  const [carrito, setCarrito] = useState<Record<number, LineaCarrito>>({});
  const [confirmando, setConfirmando] = useState(false);
  const [errorPedido, setErrorPedido] = useState("");
  const [pedidoConfirmado, setPedidoConfirmado] =
    useState<PedidoConfirmado | null>(null);
  const esComprador = sesion?.usuario.rol === "comprador";
  const lineasCarrito = Object.values(carrito);
  const productosEnCarrito = lineasCarrito.map((linea) => linea.producto);
  const total = calcularTotal(
    lineasCarrito.map(({ producto, cantidad }) => ({
      precio: producto.precio,
      cantidad,
    })),
  );

  useEffect(() => {
    void dispatch(cargarProductos({ nombre: "", pagina: 1 }));
  }, [dispatch]);

  function buscarProductos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const termino = nombre.trim();
    setBusquedaAplicada(termino);
    setPagina(1);
    setPedidoConfirmado(null);
    void dispatch(cargarProductos({ nombre: termino, pagina: 1 }));
  }

  function limpiarBusqueda() {
    setNombre("");
    setBusquedaAplicada("");
    setPagina(1);
    setPedidoConfirmado(null);
    void dispatch(cargarProductos({ nombre: "", pagina: 1 }));
  }

  async function cargarMasProductos() {
    const siguientePagina = pagina + 1;
    const resultado = await dispatch(
      cargarProductos({ nombre: busquedaAplicada, pagina: siguientePagina }),
    );

    if (cargarProductos.fulfilled.match(resultado)) {
      setPagina(siguientePagina);
    }
  }

  function agregarProducto(producto: Producto) {
    const cooperativaDelCarrito = lineasCarrito[0]?.producto.cooperativaId;

    if (
      cooperativaDelCarrito !== undefined &&
      cooperativaDelCarrito !== producto.cooperativaId
    ) {
      setErrorPedido(
        "Cada pedido debe incluir productos de una sola cooperativa. Vacía el pedido para elegir otra.",
      );
      return;
    }

    setCarrito((actual) => {
      const lineaActual = actual[producto.id];
      const cantidadActual = lineaActual?.cantidad ?? 0;

      if (cantidadActual >= producto.stock) {
        return actual;
      }

      return {
        ...actual,
        [producto.id]: { producto, cantidad: cantidadActual + 1 },
      };
    });
    setErrorPedido("");
    setPedidoConfirmado(null);
  }

  function cambiarCantidad(producto: Producto, cambio: number) {
    setCarrito((actual) => {
      const lineaActual = actual[producto.id];
      if (!lineaActual) {
        return actual;
      }

      const cantidadNueva = lineaActual.cantidad + cambio;

      if (cantidadNueva <= 0) {
        const siguiente = { ...actual };
        delete siguiente[producto.id];
        return siguiente;
      }

      if (cantidadNueva > producto.stock) {
        return actual;
      }

      return {
        ...actual,
        [producto.id]: { ...lineaActual, cantidad: cantidadNueva },
      };
    });
    setErrorPedido("");
    setPedidoConfirmado(null);
  }

  async function confirmarPedido() {
    const cooperativaId = productosEnCarrito[0]?.cooperativaId;

    if (
      !sesion ||
      !esComprador ||
      cooperativaId === undefined ||
      !Number.isSafeInteger(cooperativaId) ||
      cooperativaId < 1 ||
      productosEnCarrito.length === 0
    ) {
      setErrorPedido("Inicia sesión como comprador y agrega productos al pedido.");
      return;
    }

    setConfirmando(true);
    setErrorPedido("");
    setPedidoConfirmado(null);

    try {
      const response = await fetch("/api/pedidos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sesion.token}`,
        },
        body: JSON.stringify({
          cooperativaId,
          items: lineasCarrito.map(({ producto, cantidad }) => ({
            productoId: producto.id,
            cantidad,
          })),
        }),
      });

      if (!response.ok) {
        throw new Error(await obtenerMensajeError(response));
      }

      const respuesta: unknown = await response.json();

      if (!esPedidoConfirmado(respuesta)) {
        throw new Error("La API devolvió una confirmación de pedido inválida.");
      }

      setPedidoConfirmado(respuesta);
      setCarrito({});
      setPagina(1);
      void dispatch(
        cargarProductos({ nombre: busquedaAplicada, pagina: 1 }),
      );
    } catch (error) {
      setErrorPedido(mensajeDeError(error));
    } finally {
      setConfirmando(false);
    }
  }

  return (
    <>
      <form className={estilos.buscador} onSubmit={buscarProductos}>
        <label htmlFor="buscar-producto">Buscar productos por nombre</label>
        <div className={estilos.campoBusqueda}>
          <input
            id="buscar-producto"
            type="search"
            maxLength={150}
            value={nombre}
            onChange={(event) => setNombre(event.target.value)}
            placeholder="Ej.: miel"
          />
          <button type="submit" disabled={estado === "cargando"}>
            Buscar
          </button>
        </div>
        {busquedaAplicada && (
          <button
            type="button"
            className={estilos.botonLimpiar}
            onClick={limpiarBusqueda}
          >
            Ver todos los productos
          </button>
        )}
      </form>

      {estado === "cargando" && productos.length === 0 && (
        <p className={estilos.mensaje} role="status">
          Cargando productos...
        </p>
      )}
      {estado === "error" && productos.length === 0 && (
        <p className={estilos.mensaje} role="alert">
          No se pudieron cargar los productos.
        </p>
      )}
      {estado === "listo" && productos.length === 0 && (
        <p className={estilos.mensaje}>
          {busquedaAplicada
            ? `No hay productos que coincidan con «${busquedaAplicada}».`
            : "Todavía no hay productos disponibles."}
        </p>
      )}
      {estado === "error" && productos.length > 0 && (
        <p className={estilos.mensaje} role="alert">
          No se pudieron cargar más productos. Puedes volver a intentarlo.
        </p>
      )}
      {estado === "cargando" && productos.length > 0 && (
        <p className={estilos.mensaje} role="status">
          Cargando más productos...
        </p>
      )}

      {productos.length > 0 && (
        <>
          <p className={estilos.mensaje}>
            {esComprador
              ? "Elige productos de una cooperativa para armar tu pedido."
              : "Inicia sesión como comprador para agregar productos al pedido."}
          </p>
          <section className={estilos.catalogo} aria-label="Catálogo de productos">
            {productos.map((producto) => (
              <TarjetaProducto
                key={`${producto.cooperativaId}-${producto.id}`}
                producto={producto}
                cantidadEnCarrito={carrito[producto.id]?.cantidad ?? 0}
                onAgregar={esComprador ? agregarProducto : undefined}
              />
            ))}
          </section>
          {hayMasProductos && (
            <button
              type="button"
              className={estilos.botonMas}
              onClick={() => void cargarMasProductos()}
              disabled={estado === "cargando"}
            >
              {estado === "cargando" ? "Cargando..." : "Cargar más productos"}
            </button>
          )}
        </>
      )}

      {esComprador &&
        (lineasCarrito.length > 0 || pedidoConfirmado !== null) && (
          <section className={estilos.carrito} aria-labelledby="titulo-carrito">
            <div className={estilos.encabezadoCarrito}>
              <div>
                <h2 id="titulo-carrito">Tu pedido</h2>
                {productosEnCarrito[0] && (
                  <p>Productos de {productosEnCarrito[0].cooperativaNombre}.</p>
                )}
              </div>
              {lineasCarrito.length > 0 && (
                <button
                  type="button"
                  className={estilos.botonLimpiar}
                  onClick={() => {
                    setCarrito({});
                    setErrorPedido("");
                  }}
                >
                  Vaciar pedido
                </button>
              )}
            </div>
            {lineasCarrito.length > 0 && (
              <>
                <ul className={estilos.itemsCarrito}>
                  {lineasCarrito.map(({ producto, cantidad }) => (
                    <li key={producto.id} className={estilos.itemCarrito}>
                      <div>
                        <strong>{producto.nombre}</strong>
                        <span>
                          {formatearPrecio(producto.precio)} × {cantidad}
                        </span>
                      </div>
                      <div
                        className={estilos.controlesCantidad}
                        role="group"
                        aria-label={`Cantidad de ${producto.nombre}`}
                      >
                        <button
                          type="button"
                          aria-label={`Quitar una unidad de ${producto.nombre}`}
                          onClick={() => cambiarCantidad(producto, -1)}
                        >
                          −
                        </button>
                        <span aria-live="polite">{cantidad}</span>
                        <button
                          type="button"
                          aria-label={`Agregar una unidad de ${producto.nombre}`}
                          onClick={() => cambiarCantidad(producto, 1)}
                          disabled={cantidad >= producto.stock}
                        >
                          +
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className={estilos.totalCarrito}>
                  Total: <strong>{formatearPrecio(total)}</strong>
                </p>
              </>
            )}
            {errorPedido && (
              <p className={estilos.errorPedido} role="alert">
                {errorPedido}
              </p>
            )}
            {pedidoConfirmado && (
              <p className={estilos.confirmacion} role="status">
                Pedido #{pedidoConfirmado.id} confirmado por{" "}
                {formatearPrecio(pedidoConfirmado.total)}.
              </p>
            )}
            {lineasCarrito.length > 0 && (
              <button
                type="button"
                className={estilos.botonConfirmar}
                onClick={() => void confirmarPedido()}
                disabled={confirmando}
              >
                {confirmando ? "Confirmando..." : "Confirmar pedido"}
              </button>
            )}
          </section>
        )}
    </>
  );
}
