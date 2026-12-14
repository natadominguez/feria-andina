# Requirimientos Funcionales (el MVP)

# Requerimientos
## RF1
- Dos roles, cooperativa y comprador, con login simple.

## RF2
- ABM de productos con stock

## RF3
- El comprador arma un pedido y lo confirma; no se puede pedir más que el stock.

## RF4
- La cooperativa cambia el estado del pedido: recibido -> preparado -> entregado.

## RF5
- Panel de ventas por producto y por mes.

# Requerimientos no funcionales

## Seguridad
- Cada cooperativa ve y modifica solo lo suyo. Consultas parametrizadas. Sin secretos en el repo.

## Calidad
- Tests de las reglas de negocio (con casos borde) y de integración de los endpoints principales.

## Automatización
- Pipeline de CI que corre lint y tests en cada PR y bloquea el merge si fallan.

## Usabilidad
- Se usa bien en el celular: muchas cooperativas trabajan desde el teléfono en la feria.

## Mantenibilidad
- README que alguien nuevo puede seguir, OpenAPI actualizado y TypeScript sin any.

# No entra en el MVP
- Pagos en línea, envíos con seguimiento, notificaciones y app nativa. Esto se debe anotar en el README como próximos pasos.