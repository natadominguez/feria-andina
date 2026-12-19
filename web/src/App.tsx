import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Catalogo } from "./catalogo/Catalogo";
import "./App.css";

type RolUsuario = "cooperativa" | "comprador";
type Vista = "catalogo" | "cuenta";

interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  rol: RolUsuario;
  cooperativaId?: number;
}

interface Sesion {
  token: string;
  tipo: "Bearer";
  expiraEnSegundos: number;
  usuario: Usuario;
}

interface Producto {
  id: number;
  nombre: string;
  descripcion?: string;
  precio: number;
  stock: number;
  activo: boolean;
}

interface ValoresProducto {
  nombre: string;
  descripcion: string;
  precio: string;
  stock: string;
}

interface VentaPorProducto {
  productoId: number;
  nombre: string;
  unidades: number;
  total: number;
}

interface VentaPorMes {
  mes: string;
  unidades: number;
  total: number;
}

interface ResumenVentas {
  ventasPorProducto: VentaPorProducto[];
  ventasPorMes: VentaPorMes[];
}

const formularioVacio: ValoresProducto = {
  nombre: "",
  descripcion: "",
  precio: "",
  stock: "0",
};

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esSesion(valor: unknown): valor is Sesion {
  if (!esObjeto(valor) || !esObjeto(valor.usuario)) {
    return false;
  }

  const usuario = valor.usuario;
  return (
    typeof valor.token === "string" &&
    valor.tipo === "Bearer" &&
    typeof valor.expiraEnSegundos === "number" &&
    typeof usuario.id === "number" &&
    typeof usuario.nombre === "string" &&
    typeof usuario.correo === "string" &&
    (usuario.rol === "cooperativa" || usuario.rol === "comprador") &&
    (usuario.rol !== "cooperativa" ||
      (typeof usuario.cooperativaId === "number" && usuario.cooperativaId > 0))
  );
}

function esProducto(valor: unknown): valor is Producto {
  return (
    esObjeto(valor) &&
    typeof valor.id === "number" &&
    typeof valor.nombre === "string" &&
    (typeof valor.descripcion === "string" || valor.descripcion === undefined) &&
    typeof valor.precio === "number" &&
    typeof valor.stock === "number" &&
    typeof valor.activo === "boolean"
  );
}

function esListaProductos(valor: unknown): valor is Producto[] {
  return Array.isArray(valor) && valor.every(esProducto);
}

function esResumenVentas(valor: unknown): valor is ResumenVentas {
  return (
    esObjeto(valor) &&
    Array.isArray(valor.ventasPorProducto) &&
    valor.ventasPorProducto.every(esVentaPorProducto) &&
    Array.isArray(valor.ventasPorMes) &&
    valor.ventasPorMes.every(esVentaPorMes)
  );
}

function esVentaPorProducto(valor: unknown): valor is VentaPorProducto {
  return (
    esObjeto(valor) &&
    typeof valor.productoId === "number" &&
    Number.isSafeInteger(valor.productoId) &&
    valor.productoId > 0 &&
    typeof valor.nombre === "string" &&
    typeof valor.unidades === "number" &&
    Number.isSafeInteger(valor.unidades) &&
    valor.unidades > 0 &&
    typeof valor.total === "number" &&
    Number.isFinite(valor.total) &&
    valor.total >= 0
  );
}

function esVentaPorMes(valor: unknown): valor is VentaPorMes {
  return (
    esObjeto(valor) &&
    typeof valor.mes === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(valor.mes) &&
    typeof valor.unidades === "number" &&
    Number.isSafeInteger(valor.unidades) &&
    valor.unidades > 0 &&
    typeof valor.total === "number" &&
    Number.isFinite(valor.total) &&
    valor.total >= 0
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
    return `La solicitud falló (${response.status}).`;
  }

  return `La solicitud falló (${response.status}).`;
}

function mensajeDeError(error: unknown): string {
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

function obtenerProductosUrl(): string {
  return "/api/cooperativas/productos";
}

export function App() {
  const [vista, setVista] = useState<Vista>("catalogo");
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [errorSesion, setErrorSesion] = useState("");
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  function iniciarSesion(nuevaSesion: Sesion) {
    setSesion(nuevaSesion);
    setVista("cuenta");
    setErrorSesion("");
  }

  async function cerrarSesion() {
    if (!sesion) {
      return;
    }

    setCerrandoSesion(true);
    setErrorSesion("");

    try {
      const response = await fetch("/api/autenticacion/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${sesion.token}` },
      });

      if (!response.ok) {
        throw new Error(await obtenerMensajeError(response));
      }

      setSesion(null);
      setVista("catalogo");
    } catch (error) {
      setErrorSesion(mensajeDeError(error));
    } finally {
      setCerrandoSesion(false);
    }
  }

  return (
    <main className="pagina">
      <header className="encabezado">
        <div className="barra-superior">
          <div className="marca-bloque">
            <span className="marca-simbolo" aria-hidden="true">FA</span>
            <div>
              <p className="marca">FERIA ANDINA</p>
              <span className="marca-lema">Quebrada de Humahuaca · Jujuy</span>
            </div>
          </div>
          <nav className="navegacion" aria-label="Navegación principal">
            <button
              type="button"
              className={vista === "catalogo" ? "boton-nav activo" : "boton-nav"}
              onClick={() => setVista("catalogo")}
            >
              Catálogo
            </button>
            <button
              type="button"
              className={vista === "cuenta" ? "boton-nav activo" : "boton-nav"}
              onClick={() => setVista("cuenta")}
            >
              {sesion ? "Mi cuenta" : "Ingresar"}
            </button>
          </nav>
        </div>
        {vista === "catalogo" && (
          <div className="portada">
            <div className="portada-texto">
              <p className="portada-etiqueta">
                <span aria-hidden="true" />
                Manos de la Quebrada · Jujuy
              </p>
              <h1>
                Productos de la Quebrada, <em>hechos en comunidad.</em>
              </h1>
              <p className="introduccion">
                Conoce los productos de Manos de la Quebrada, una cooperativa
                jujeña.
              </p>
              <div className="portada-acciones">
                <a className="boton-principal" href="#catalogo">
                  Explorar la feria <span aria-hidden="true">↓</span>
                </a>
                <button
                  type="button"
                  className="boton-enlace"
                  onClick={() => setVista("cuenta")}
                >
                  Soy parte de una cooperativa <span aria-hidden="true">→</span>
                </button>
              </div>
              <p className="portada-nota">
                <span aria-hidden="true">✳</span>
                Una ventana a los saberes y productos de la Quebrada.
              </p>
            </div>
            <div className="portada-arte" aria-hidden="true">
              <span className="arte-etiqueta arte-etiqueta-superior">
                HUMAHUACA · JUJUY
              </span>
              <svg
                className="arte-paisaje"
                viewBox="0 0 520 440"
                preserveAspectRatio="xMidYMid slice"
                focusable="false"
              >
                <circle className="arte-sol" cx="366" cy="112" r="58" />
                <path
                  className="arte-montana-fondo"
                  d="M0 264 112 142l55 58 112-133 168 197v176H0z"
                />
                <path
                  className="arte-montana-media"
                  d="m0 280 108-91 74 61 111-100 91 91 78-50 58 57v192H0z"
                />
                <path
                  className="arte-campo"
                  d="M0 302c88-33 148 15 226-7s177-49 294-5v150H0z"
                />
                <path className="arte-surco" d="M40 440c96-78 199-90 360-127" />
                <path className="arte-surco" d="M137 440c80-52 184-72 328-88" />
                <path className="arte-surco" d="M265 440c47-29 108-43 218-48" />
              </svg>
              <span className="arte-etiqueta arte-etiqueta-inferior">
                <span className="arte-punto" />
                Hecho en comunidad
              </span>
              <span className="arte-sello">
                <span>DEL ORIGEN</span>
                <strong>A TU MESA</strong>
              </span>
            </div>
          </div>
        )}
      </header>

      {vista === "catalogo" ? (
        <section
          className="contenido"
          id="catalogo"
          aria-labelledby="titulo-catalogo"
        >
          <div className="titulo-seccion">
            <div>
              <p className="sobretitulo">Encuentra tu próxima historia favorita</p>
              <h2 id="titulo-catalogo">Explora la feria</h2>
              <p className="catalogo-descripcion">
                Descubre productos de todas las cooperativas y búscalos por nombre.
              </p>
            </div>
          </div>
          <Catalogo sesion={sesion ?? undefined} />
        </section>
      ) : (
        <section className="contenido" aria-labelledby="titulo-cuenta">
          {sesion ? (
            <div className="panel-cuenta">
              <div className="titulo-seccion">
                <div>
                  <p className="sobretitulo">Cuenta</p>
                  <h2 id="titulo-cuenta">Hola, {sesion.usuario.nombre}</h2>
                </div>
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => void cerrarSesion()}
                  disabled={cerrandoSesion}
                >
                  {cerrandoSesion ? "Cerrando..." : "Cerrar sesión"}
                </button>
              </div>
              <p className="ayuda">
                Sesión iniciada como {sesion.usuario.rol} ({sesion.usuario.correo}).
                {sesion.usuario.rol === "cooperativa" &&
                  ` ID de cooperativa: ${sesion.usuario.cooperativaId}.`}
              </p>
              {errorSesion && (
                <p className="error-formulario" role="alert">
                  {errorSesion}
                </p>
              )}
              {sesion.usuario.rol === "cooperativa" ? (
                <>
                  <PanelProductos sesion={sesion} />
                  <PanelVentas token={sesion.token} />
                </>
              ) : (
                <p className="ayuda">
                  Ya puedes iniciar sesión como comprador. Explora el catálogo
                  desde la pestaña correspondiente.
                </p>
              )}
            </div>
          ) : (
            <Acceso onAutenticado={iniciarSesion} />
          )}
        </section>
      )}

      <footer className="pie">
        Manos de la Quebrada · Quebrada de Humahuaca, Jujuy.
      </footer>
    </main>
  );
}

function Acceso({ onAutenticado }: { onAutenticado: (sesion: Sesion) => void }) {
  const [modo, setModo] = useState<"login" | "registro">("login");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [rol, setRol] = useState<RolUsuario>("cooperativa");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCargando(true);
    setError("");

    try {
      const response = await fetch(
        `/api/autenticacion/${modo === "registro" ? "registro" : "login"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            modo === "registro"
              ? { nombre, correo, contrasena, rol }
              : { correo, contrasena },
          ),
        },
      );

      if (!response.ok) {
        throw new Error(await obtenerMensajeError(response));
      }

      const respuesta: unknown = await response.json();

      if (!esSesion(respuesta)) {
        throw new Error("La API devolvió una respuesta de sesión inválida.");
      }

      onAutenticado(respuesta);
    } catch (error) {
      setError(mensajeDeError(error));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="panel-cuenta">
      <p className="sobretitulo">Acceso a Feria Andina</p>
      <h2 id="titulo-cuenta">
        {modo === "registro" ? "Crear una cuenta" : "Iniciar sesión"}
      </h2>
      <div className="selector-modo" role="group" aria-label="Tipo de acceso">
        <button
          type="button"
          className={modo === "login" ? "boton-nav activo" : "boton-nav"}
          onClick={() => {
            setModo("login");
            setError("");
          }}
        >
          Ingresar
        </button>
        <button
          type="button"
          className={modo === "registro" ? "boton-nav activo" : "boton-nav"}
          onClick={() => {
            setModo("registro");
            setError("");
          }}
        >
          Crear cuenta
        </button>
      </div>
      <form className="formulario-cuenta" onSubmit={(event) => void enviar(event)}>
        {modo === "registro" && (
          <>
            <label htmlFor="nombre-cuenta">
              {rol === "cooperativa" ? "Nombre de la cooperativa" : "Tu nombre"}
            </label>
            <input
              id="nombre-cuenta"
              type="text"
              autoComplete="name"
              minLength={2}
              maxLength={150}
              required
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
            />
            <label htmlFor="rol-cuenta">Tipo de cuenta</label>
            <select
              id="rol-cuenta"
              value={rol}
              onChange={(event) => setRol(event.target.value as RolUsuario)}
            >
              <option value="cooperativa">Cooperativa</option>
              <option value="comprador">Comprador</option>
            </select>
          </>
        )}
        <label htmlFor="correo-cuenta">Correo electrónico</label>
        <input
          id="correo-cuenta"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          value={correo}
          onChange={(event) => setCorreo(event.target.value)}
        />
        <label htmlFor="contrasena-cuenta">Contraseña</label>
        <input
          id="contrasena-cuenta"
          type="password"
          autoComplete={modo === "registro" ? "new-password" : "current-password"}
          minLength={modo === "registro" ? 10 : undefined}
          maxLength={128}
          required
          value={contrasena}
          onChange={(event) => setContrasena(event.target.value)}
        />
        {error && (
          <p className="error-formulario" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={cargando}>
          {cargando
            ? "Un momento..."
            : modo === "registro"
              ? "Crear cuenta"
              : "Iniciar sesión"}
        </button>
      </form>
    </div>
  );
}

function PanelProductos({ sesion }: { sesion: Sesion }) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [valores, setValores] = useState<ValoresProducto>(formularioVacio);
  const [productoEditando, setProductoEditando] = useState<number | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const cargarProductos = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const response = await fetch(obtenerProductosUrl(), {
        headers: { Authorization: `Bearer ${sesion.token}` },
      });

      if (!response.ok) {
        throw new Error(await obtenerMensajeError(response));
      }

      const respuesta: unknown = await response.json();

      if (!esListaProductos(respuesta)) {
        throw new Error("La API devolvió una lista de productos inválida.");
      }

      setProductos(respuesta);
      return true;
    } catch (error) {
      setError(mensajeDeError(error));
      return false;
    } finally {
      setCargando(false);
    }
  }, [sesion.token]);

  useEffect(() => {
    void cargarProductos();
  }, [cargarProductos]);

  function editar(producto: Producto) {
    setProductoEditando(producto.id);
    setValores({
      nombre: producto.nombre,
      descripcion: producto.descripcion ?? "",
      precio: String(producto.precio),
      stock: String(producto.stock),
    });
    setMensaje("");
  }

  function cancelarEdicion(limpiarMensaje = true) {
    setProductoEditando(null);
    setValores(formularioVacio);
    if (limpiarMensaje) {
      setMensaje("");
    }
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuardando(true);
    setError("");
    setMensaje("");

    const actualizando = productoEditando !== null;
    try {
      const response = await fetch(
        actualizando
          ? `${obtenerProductosUrl()}/${productoEditando}`
          : obtenerProductosUrl(),
        {
        method: actualizando ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sesion.token}`,
        },
        body: JSON.stringify({
          nombre: valores.nombre,
          descripcion: valores.descripcion,
          precio: Number(valores.precio),
          stock: Number(valores.stock),
        }),
        },
      );

      if (!response.ok) {
        throw new Error(await obtenerMensajeError(response));
      }

      const listaActualizada = await cargarProductos();
      cancelarEdicion(false);
      setMensaje(
        listaActualizada
          ? actualizando
            ? "Producto actualizado."
            : "Producto creado."
          : "El producto se guardó, pero no se pudo actualizar la lista.",
      );
    } catch (error) {
      setError(mensajeDeError(error));
    } finally {
      setGuardando(false);
    }
  }

  async function darDeBaja(producto: Producto) {
    setError("");
    setMensaje("");

    try {
      const response = await fetch(`${obtenerProductosUrl()}/${producto.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${sesion.token}` },
      });

      if (!response.ok) {
        throw new Error(await obtenerMensajeError(response));
      }

      await cargarProductos();
      setMensaje(`Se dio de baja «${producto.nombre}».`);
    } catch (error) {
      setError(mensajeDeError(error));
    }
  }

  return (
    <section className="gestion-productos" aria-labelledby="titulo-productos-propios">
      <div className="titulo-seccion">
        <div>
          <p className="sobretitulo">Administración</p>
          <h2 id="titulo-productos-propios">Mis productos</h2>
        </div>
      </div>
      <form className="formulario-producto" onSubmit={(event) => void guardar(event)}>
        <h3>{productoEditando === null ? "Agregar producto" : "Editar producto"}</h3>
        <label htmlFor="producto-nombre">Nombre</label>
        <input
          id="producto-nombre"
          type="text"
          maxLength={150}
          required
          value={valores.nombre}
          onChange={(event) =>
            setValores({ ...valores, nombre: event.target.value })
          }
        />
        <label htmlFor="producto-descripcion">Descripción</label>
        <textarea
          id="producto-descripcion"
          maxLength={5000}
          rows={3}
          value={valores.descripcion}
          onChange={(event) =>
            setValores({ ...valores, descripcion: event.target.value })
          }
        />
        <div className="campos-producto">
          <div>
            <label htmlFor="producto-precio">Precio</label>
            <input
              id="producto-precio"
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              required
              value={valores.precio}
              onChange={(event) =>
                setValores({ ...valores, precio: event.target.value })
              }
            />
          </div>
          <div>
            <label htmlFor="producto-stock">Stock</label>
            <input
              id="producto-stock"
              type="number"
              min="0"
              max="2147483647"
              step="1"
              required
              value={valores.stock}
              onChange={(event) =>
                setValores({ ...valores, stock: event.target.value })
              }
            />
          </div>
        </div>
        <div className="acciones-formulario">
          <button type="submit" disabled={guardando}>
            {guardando
              ? "Guardando..."
              : productoEditando === null
                ? "Agregar producto"
                : "Guardar cambios"}
          </button>
          {productoEditando !== null && (
            <button
              type="button"
              className="boton-secundario"
              onClick={() => cancelarEdicion()}
            >
              Cancelar
            </button>
          )}
        </div>
      </form>
      {error && (
        <p className="error-formulario" role="alert">
          {error}
        </p>
      )}
      {mensaje && <p className="mensaje-exito" role="status">{mensaje}</p>}
      <div className="lista-productos">
        <h3>Productos registrados</h3>
        {cargando ? (
          <p className="ayuda">Cargando productos...</p>
        ) : productos.length === 0 ? (
          <p className="ayuda">Todavía no cargaste productos.</p>
        ) : (
          productos.map((producto) => (
            <article className="producto-admin" key={producto.id}>
              <div>
                <h4>{producto.nombre}</h4>
                <p>
                  ${producto.precio.toFixed(2)} · Stock: {producto.stock}
                </p>
                {producto.descripcion && <p>{producto.descripcion}</p>}
                {!producto.activo && (
                  <span className="estado-producto">Dado de baja</span>
                )}
              </div>
              <div className="acciones-producto">
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => editar(producto)}
                >
                  Editar
                </button>
                {producto.activo && (
                  <button
                    type="button"
                    className="boton-peligro"
                    onClick={() => void darDeBaja(producto)}
                  >
                    Dar de baja
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

function PanelVentas({ token }: { token: string }) {
  const [resumen, setResumen] = useState<ResumenVentas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargarVentas = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const response = await fetch("/api/cooperativas/ventas", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        throw new Error(await obtenerMensajeError(response));
      }

      const respuesta: unknown = await response.json();

      if (!esResumenVentas(respuesta)) {
        throw new Error("La API devolvió un resumen de ventas inválido.");
      }

      setResumen(respuesta);
    } catch (error) {
      setError(mensajeDeError(error));
    } finally {
      setCargando(false);
    }
  }, [token]);

  useEffect(() => {
    void cargarVentas();
  }, [cargarVentas]);

  return (
    <section
      className="gestion-productos panel-ventas"
      aria-labelledby="titulo-panel-ventas"
    >
      <div className="titulo-seccion">
        <div>
          <p className="sobretitulo">Resumen</p>
          <h2 id="titulo-panel-ventas">Panel de ventas</h2>
        </div>
        <button
          type="button"
          className="boton-secundario"
          onClick={() => void cargarVentas()}
          disabled={cargando}
        >
          {cargando ? "Actualizando..." : "Actualizar"}
        </button>
      </div>
      {cargando && <p className="ayuda">Cargando ventas...</p>}
      {error && (
        <p className="error-formulario" role="alert">
          {error}
        </p>
      )}
      {resumen && (
        <div className="ventas-resumen">
          <section aria-labelledby="titulo-ventas-producto">
            <h3 id="titulo-ventas-producto">Ventas por producto</h3>
            {resumen.ventasPorProducto.length === 0 ? (
              <p className="ayuda">Todavía no hay ventas registradas.</p>
            ) : (
              <div className="tabla-ventas-contenedor">
                <table className="tabla-ventas">
                  <thead>
                    <tr>
                      <th scope="col">Producto</th>
                      <th scope="col">Unidades</th>
                      <th scope="col">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumen.ventasPorProducto.map((venta) => (
                      <tr key={venta.productoId}>
                        <th scope="row">{venta.nombre}</th>
                        <td>{venta.unidades}</td>
                        <td>{formatearPrecio(venta.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section aria-labelledby="titulo-ventas-mes">
            <h3 id="titulo-ventas-mes">Ventas por mes</h3>
            {resumen.ventasPorMes.length === 0 ? (
              <p className="ayuda">Todavía no hay ventas registradas.</p>
            ) : (
              <div className="tabla-ventas-contenedor">
                <table className="tabla-ventas">
                  <thead>
                    <tr>
                      <th scope="col">Mes</th>
                      <th scope="col">Unidades</th>
                      <th scope="col">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumen.ventasPorMes.map((venta) => (
                      <tr key={venta.mes}>
                        <th scope="row">{formatearMes(venta.mes)}</th>
                        <td>{venta.unidades}</td>
                        <td>{formatearPrecio(venta.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

function formatearMes(mes: string): string {
  const [anio, numeroMes] = mes.split("-");
  const fecha = new Date(Date.UTC(Number(anio), Number(numeroMes) - 1, 1));
  return fecha.toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
