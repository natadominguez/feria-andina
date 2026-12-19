# Modelo de datos

Esquema relacional para PostgreSQL: [schema.sql](../api/schema.sql).

```mermaid
erDiagram
    COOPERATIVAS ||--o| USUARIOS : tiene_cuenta
    USUARIOS ||--o{ SESIONES : autentica
    COOPERATIVAS ||--o{ PRODUCTORES : agrupa
    COOPERATIVAS ||--o{ PRODUCTOS : ofrece
    COOPERATIVAS ||--o{ PEDIDOS : recibe
    PEDIDOS ||--o{ DETALLE_PEDIDO : contiene
    PRODUCTOS ||--o{ DETALLE_PEDIDO : aparece_en
```

| Tabla | Columnas principales | Reglas |
|---|---|---|
| `cooperativas` | `id` (PK), `nombre`, `created_at` | Una cooperativa ofrece productos y recibe pedidos. |
| `usuarios` | `id` (PK), `nombre`, `correo`, `password_hash`, `rol`, `cooperativa_id` (FK opcional y único) | El correo es único; el rol es `cooperativa` o `comprador`. Las contraseñas se almacenan derivadas con scrypt. |
| `sesiones` | `token_hash` (PK), `usuario_id` (FK), `expires_at`, `created_at` | Guarda el hash del token Bearer, nunca el token en texto plano; las sesiones vencen a las 24 horas. |
| `productores` | `id` (PK), `cooperativa_id` (FK), `nombre`, `apellido`, `telefono`, `localidad`, `activo`, `created_at` | Cada productor pertenece a una cooperativa; los registros se desactivan sin eliminarlos. |
| `productos` | `id` (PK), `cooperativa_id` (FK), `nombre`, `descripcion`, `precio`, `stock`, `activo`, `created_at` | Cada producto pertenece a una cooperativa. Precio y stock no pueden ser negativos. |
| `pedidos` | `id` (PK), `cooperativa_id` (FK), `estado`, `created_at` | Cada pedido corresponde a una cooperativa. El estado comienza en `recibido` y admite `recibido`, `preparado` o `entregado`. |
| `detalle_pedido` | `pedido_id` (FK), `producto_id` (FK), `cooperativa_id` (FK), `cantidad`, `precio_unitario` | Resuelve la relación muchos a muchos entre pedidos y productos. Su clave primaria es (`pedido_id`, `producto_id`); cantidad debe ser positiva. |

## Relaciones y decisiones

- Una cooperativa tiene muchos productos y pedidos; cada producto y pedido pertenece a una sola cooperativa.
- Una cuenta con rol cooperativa se asocia a una cooperativa; las cuentas comprador no tienen una cooperativa asociada.
- Una cooperativa tiene muchos productores; cada productor pertenece a una sola cooperativa.
- El registro crea la cuenta y, para el rol cooperativa, también crea su cooperativa en una transacción. Las sesiones Bearer usan tokens aleatorios, se almacenan hasheados y vencen en 24 horas.
- `detalle_pedido` resuelve la relación muchos a muchos y conserva la cantidad y el precio unitario al confirmar, para que cambios posteriores al precio del catálogo no alteren pedidos existentes. La aplicación debe exigir al menos una línea para confirmar un pedido.
- Las claves foráneas compuestas de `detalle_pedido` garantizan que el producto de cada línea pertenezca a la misma cooperativa que el pedido.
- Los productos usados en pedidos y las cooperativas referenciadas no se pueden eliminar; se pueden desactivar productos con `activo = false`. Al eliminar un pedido, sus líneas se eliminan en cascada.
- El total se obtiene sumando `cantidad * precio_unitario` de sus líneas; no se almacena para evitar inconsistencias.
- El esquema permite cuentas comprador en `usuarios`, pero todavía no relaciona esos usuarios con `pedidos`. La creación del pedido debe validar y descontar stock dentro de una transacción para evitar ventas por encima del inventario.

## Contratos de autenticación, productos y pedidos

Las rutas protegidas validan el token Bearer contra `sesiones` y establecen `req.usuario`. El comprador todavía no está relacionado con `pedidos`, por lo que actualmente solo la cooperativa dueña puede consultar el pedido. Habilitar la consulta por compradores requiere persistir esa relación.

| Método y ruta | Body | Éxito | Errores |
|---|---|---|---|
| `POST /autenticacion/registro` | `{"nombre":"Manos de la Quebrada","correo":"coop@feria.test","contrasena":"una-clave-segura","rol":"cooperativa"}`. Para comprador, `rol` es `comprador`; `nombre`, `correo`, `contrasena` y `rol` son obligatorios. | `201 Created`: token Bearer y perfil con rol reconocido. Para cooperativa, incluye `cooperativaId`. | `400`: body inválido. `409`: correo ya registrado. |
| `POST /autenticacion/login` | `{"correo":"coop@feria.test","contrasena":"una-clave-segura"}`. | `200 OK`: token Bearer y perfil con rol reconocido. | `400`: formato inválido. `401`: credenciales incorrectas. |
| `POST /autenticacion/logout` | Sin body. Requiere `Authorization: Bearer <token>`. | `204 No Content`: sesión invalidada. | `401`: falta token o la sesión expiró. |
| `GET /cooperativas/productos` | Sin body. Requiere rol cooperativa. | `200 OK`: lista de productos propios, incluidos los inactivos; incluye `activo`. | `401`: falta autenticación. `403`: el usuario no es cooperativa. |
| `POST /cooperativas/productos` | `{"nombre":"Miel","descripcion":"Miel artesanal","precio":1250.50,"stock":10}`. `descripcion` es opcional; el ID de cooperativa se toma de la sesión. | `201 Created`: producto creado con `id` y `activo`. | `400`: body inválido. `401`: falta autenticación. `403`: el usuario no es cooperativa. |
| `PATCH /cooperativas/productos/{productoId}` | Uno o más campos de producto: `nombre`, `descripcion`, `precio`, `stock`. Se permite `descripcion: null` para quitarla. | `200 OK`: producto actualizado. | `400`: ID o body inválido. `401`: falta autenticación. `403`: el usuario no es cooperativa. `404`: producto inexistente o ajeno. |
| `DELETE /cooperativas/productos/{productoId}` | Sin body. Requiere rol cooperativa. | `204 No Content`: producto desactivado sin borrar sus referencias históricas. | `400`: ID inválido. `401`: falta autenticación. `403`: el usuario no es cooperativa. `404`: producto inexistente, ajeno o ya inactivo. |
| `GET /cooperativas/ventas` | Sin body. Requiere rol cooperativa. | `200 OK`: `ventasPorProducto` y `ventasPorMes`, con unidades y total; el mes usa `YYYY-MM` UTC. Incluye todos los pedidos confirmados, sin importar su estado. Si no hay pedidos, devuelve ambas listas vacías. | `401`: falta autenticación. `403`: el usuario no es cooperativa. |
| `GET /productos?nombre=miel&pagina=1` | Sin body. `cooperativaId` es opcional; si se omite, busca en todas las cooperativas. `nombre` es opcional y filtra por coincidencia parcial, sin distinguir mayúsculas. `pagina` comienza en `1`. | `200 OK`: lista de productos activos con `cooperativaId`, `cooperativaNombre`, `id`, `nombre`, `precio`, `stock` y `descripcion` cuando existe. Devuelve 20 por página, ordenados por nombre e ID. | `400`: parámetros inválidos; `nombre` admite hasta 150 caracteres. |
| `GET /cooperativas/{id}/productores` | Sin body. Requiere sesión autenticada de la cooperativa indicada. | `200 OK`: lista de productores ordenada por apellido y nombre; puede estar vacía. Incluye datos de contacto y estado `activo`. | `400`: ID inválido. `401`: falta autenticación. `403`: el usuario no es la cooperativa solicitada. `404`: la cooperativa autenticada no existe. |
| `POST /pedidos` | `{"cooperativaId": 15, "items": [{"productoId": 42, "cantidad": 2}]}` | `201 Created`: pedido creado con `estado: "recibido"`, sus líneas, `total` y `createdAt`. El precio se toma del catálogo, no del body. | `400`: body inválido, lista vacía o producto repetido. `401`: falta autenticación. `403`: el usuario no es comprador. `404`: cooperativa o producto inexistente. `409`: producto de otra cooperativa, inactivo o stock insuficiente. |
| `GET /pedidos/{pedidoId}` | Sin body. | `200 OK`: pedido con sus líneas, total y fecha de creación. | `400`: ID inválido. `401`: falta autenticación. `403`: el usuario no tiene acceso; actualmente no se puede verificar la propiedad del comprador. `404`: pedido inexistente. |
| `PATCH /pedidos/{pedidoId}/estado` | `{"estado": "preparado"}` o `{"estado": "entregado"}`. | `200 OK`: pedido actualizado, con su representación completa. | `400`: ID o estado inválido. `401`: falta autenticación. `403`: el usuario no es una cooperativa. `404`: pedido inexistente o perteneciente a otra cooperativa. `409`: transición no permitida. |

### Validaciones y códigos HTTP

| Endpoint | Validación | Código HTTP |
|---|---|---|
| `GET /productos` | `cooperativaId` y `nombre` son opcionales; si se informan, el ID debe ser positivo seguro y el nombre tener hasta 150 caracteres. `pagina` debe ser positiva y el offset no puede exceder el rango seguro. | `400 Bad Request` |
| `GET /cooperativas/{id}/productores` | No hay sesión autenticada. | `401 Unauthorized` |
| `GET /cooperativas/{id}/productores` | `id` no es un entero positivo seguro. | `400 Bad Request` |
| `GET /cooperativas/{id}/productores` | El usuario no tiene rol cooperativa o intenta consultar otra cooperativa. | `403 Forbidden` |
| `GET /cooperativas/{id}/productores` | No existe la cooperativa autenticada. | `404 Not Found` |
| `POST /pedidos` | No hay sesión autenticada. | `401 Unauthorized` |
| `POST /pedidos` | El usuario autenticado no tiene rol comprador. | `403 Forbidden` |
| `POST /pedidos` | Body inválido o con campos extra; `cooperativaId` y `productoId` deben ser enteros positivos; `items` no puede estar vacío; cada `cantidad` debe ser un entero positivo; no se admite repetir un `productoId`. | `400 Bad Request` |
| `POST /pedidos` | No existe la cooperativa o alguno de los productos. | `404 Not Found` |
| `POST /pedidos` | Un producto no pertenece a la cooperativa indicada, está inactivo o no tiene stock suficiente. La operación completa se revierte. | `409 Conflict` |
| `GET /pedidos/{pedidoId}` | No hay sesión autenticada. | `401 Unauthorized` |
| `GET /pedidos/{pedidoId}` | `pedidoId` no es un entero positivo. | `400 Bad Request` |
| `GET /pedidos/{pedidoId}` | El usuario autenticado no tiene permiso para consultar el pedido. | `403 Forbidden` |
| `GET /pedidos/{pedidoId}` | No existe el pedido. | `404 Not Found` |
| `PATCH /pedidos/{pedidoId}/estado` | No hay sesión autenticada. | `401 Unauthorized` |
| `PATCH /pedidos/{pedidoId}/estado` | `pedidoId` no es un entero positivo; falta `estado`, el valor no es `preparado` o `entregado`, o el body contiene campos extra. | `400 Bad Request` |
| `PATCH /pedidos/{pedidoId}/estado` | El usuario no tiene rol cooperativa. | `403 Forbidden` |
| `PATCH /pedidos/{pedidoId}/estado` | El pedido no existe o no pertenece a la cooperativa autenticada. | `404 Not Found` |
| `PATCH /pedidos/{pedidoId}/estado` | El nuevo estado salta, repite o retrocede la secuencia permitida. | `409 Conflict` |

Todas las respuestas de error usan el mismo formato, por ejemplo:

```json
{ "error": "Stock insuficiente para el producto 42" }
```

### Tests de integración de pedidos

Los tests de integración de `POST /pedidos` usan PostgreSQL y crean un esquema
aislado por caso a partir de `api/schema.sql`; al terminar, eliminan únicamente
ese esquema. Configura `TEST_DATABASE_URL` para apuntar a una base de prueba con
permisos para crear y eliminar esquemas, y ejecútalos con `npm run test:integration`
dentro de `api/`. Sin esa variable, los tres casos se muestran como omitidos
cuando se ejecuta la suite general.

La creación valida todas las líneas y descuenta stock en una única transacción; si una línea falla, no se crea el pedido ni se modifica el stock. El pedido comienza en `recibido`; el cliente no envía ese estado ni precios. El estado solo puede avanzar `recibido` → `preparado` → `entregado`; no se permiten saltos, repeticiones ni retrocesos. No se incluyen pagos ni envíos.

Ejemplo de respuesta exitosa de creación o consulta:

```json
{
  "id": 104,
  "cooperativaId": 15,
  "estado": "recibido",
  "items": [
    { "productoId": 42, "cantidad": 2, "precioUnitario": 1800.00 }
  ],
  "total": 3600.00,
  "createdAt": "2026-12-13T15:00:00Z"
}
```