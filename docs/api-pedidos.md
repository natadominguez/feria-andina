# Modelo de datos

Esquema relacional para PostgreSQL: [schema.sql](../api/schema.sql).

```mermaid
erDiagram
    COOPERATIVAS ||--o{ PRODUCTORES : agrupa
    COOPERATIVAS ||--o{ PRODUCTOS : ofrece
    COOPERATIVAS ||--o{ PEDIDOS : recibe
    PEDIDOS ||--o{ DETALLE_PEDIDO : contiene
    PRODUCTOS ||--o{ DETALLE_PEDIDO : aparece_en
```

| Tabla | Columnas principales | Reglas |
|---|---|---|
| `cooperativas` | `id` (PK), `nombre`, `created_at` | Una cooperativa ofrece productos y recibe pedidos. |
| `productores` | `id` (PK), `cooperativa_id` (FK), `nombre`, `apellido`, `telefono`, `localidad`, `activo`, `created_at` | Cada productor pertenece a una cooperativa; los registros se desactivan sin eliminarlos. |
| `productos` | `id` (PK), `cooperativa_id` (FK), `nombre`, `descripcion`, `precio`, `stock`, `activo`, `created_at` | Cada producto pertenece a una cooperativa. Precio y stock no pueden ser negativos. |
| `pedidos` | `id` (PK), `cooperativa_id` (FK), `estado`, `created_at` | Cada pedido corresponde a una cooperativa. El estado comienza en `recibido` y admite `recibido`, `preparado` o `entregado`. |
| `detalle_pedido` | `pedido_id` (FK), `producto_id` (FK), `cooperativa_id` (FK), `cantidad`, `precio_unitario` | Resuelve la relación muchos a muchos entre pedidos y productos. Su clave primaria es (`pedido_id`, `producto_id`); cantidad debe ser positiva. |

## Relaciones y decisiones

- Una cooperativa tiene muchos productos y pedidos; cada producto y pedido pertenece a una sola cooperativa.
- Una cooperativa tiene muchos productores; cada productor pertenece a una sola cooperativa.
- `detalle_pedido` resuelve la relación muchos a muchos y conserva la cantidad y el precio unitario al confirmar, para que cambios posteriores al precio del catálogo no alteren pedidos existentes. La aplicación debe exigir al menos una línea para confirmar un pedido.
- Las claves foráneas compuestas de `detalle_pedido` garantizan que el producto de cada línea pertenezca a la misma cooperativa que el pedido.
- Los productos usados en pedidos y las cooperativas referenciadas no se pueden eliminar; se pueden desactivar productos con `activo = false`. Al eliminar un pedido, sus líneas se eliminan en cascada.
- El total se obtiene sumando `cantidad * precio_unitario` de sus líneas; no se almacena para evitar inconsistencias.
- El esquema no incluye la entidad comprador, que queda fuera de este modelo. La creación del pedido debe validar y descontar stock dentro de una transacción para evitar ventas por encima del inventario.

## Contrato de pedidos

Las rutas requieren una sesión autenticada. La API espera que un middleware externo la valide y establezca `req.usuario`; ese middleware todavía no está implementado. El comprador no está relacionado con `pedidos`, por lo que actualmente solo la cooperativa dueña puede consultar el pedido. Habilitar la consulta por compradores requiere persistir esa relación.

| Método y ruta | Body | Éxito | Errores |
|---|---|---|---|
| `GET /productos?cooperativaId=15&pagina=1` | Sin body. `cooperativaId` es obligatorio; `pagina` es opcional y comienza en `1`. | `200 OK`: lista de productos activos con `id`, `nombre`, `precio`, `stock` y `descripcion` cuando existe. Devuelve 20 por página, ordenados por nombre e ID. | `400`: `cooperativaId` o `pagina` inválidos. |
| `GET /cooperativas/{id}/productores` | Sin body. Requiere sesión autenticada de la cooperativa indicada. | `200 OK`: lista de productores ordenada por apellido y nombre; puede estar vacía. Incluye datos de contacto y estado `activo`. | `400`: ID inválido. `401`: falta autenticación. `403`: el usuario no es la cooperativa solicitada. `404`: la cooperativa autenticada no existe. |
| `POST /pedidos` | `{"cooperativaId": 15, "items": [{"productoId": 42, "cantidad": 2}]}` | `201 Created`: pedido creado con `estado: "recibido"`, sus líneas, `total` y `createdAt`. El precio se toma del catálogo, no del body. | `400`: body inválido, lista vacía o producto repetido. `401`: falta autenticación. `403`: el usuario no es comprador. `404`: cooperativa o producto inexistente. `409`: producto de otra cooperativa, inactivo o stock insuficiente. |
| `GET /pedidos/{pedidoId}` | Sin body. | `200 OK`: pedido con sus líneas, total y fecha de creación. | `400`: ID inválido. `401`: falta autenticación. `403`: el usuario no tiene acceso; actualmente no se puede verificar la propiedad del comprador. `404`: pedido inexistente. |
| `PATCH /pedidos/{pedidoId}/estado` | `{"estado": "preparado"}` o `{"estado": "entregado"}`. | `200 OK`: pedido actualizado, con su representación completa. | `400`: ID o estado inválido. `401`: falta autenticación. `403`: la cooperativa autenticada no es dueña del pedido. `404`: pedido inexistente. `409`: transición no permitida. |

### Validaciones y códigos HTTP

| Endpoint | Validación | Código HTTP |
|---|---|---|
| `GET /productos` | `cooperativaId` es obligatorio y ambos parámetros deben ser enteros positivos seguros; `pagina` comienza en `1` y el offset no puede exceder el rango seguro. | `400 Bad Request` |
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
| `PATCH /pedidos/{pedidoId}/estado` | El pedido no pertenece a la cooperativa autenticada. | `403 Forbidden` |
| `PATCH /pedidos/{pedidoId}/estado` | No existe el pedido. | `404 Not Found` |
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