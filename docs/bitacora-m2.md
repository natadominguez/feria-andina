# Bitácora M2 · Diseño de la API de pedidos

## Herramienta usada
Copilot

## Cadena de prompts
### Paso 1 · Modelo de datos
- Prompt: Proponé las tablas cooperativas, productos y pedidos, con sus relaciones.
- Qué revisé: …
- Qué corregí y por qué: …

### Paso 2 · Contrato de endpoints
- Prompt: Con ese modelo, definí método, ruta, body,  respuestas exitosas y errores (código
HTTP + { error: string }) para crear un pedido, consultarlo y cambiar su estado.
Restricciones: solo lo necesario para el MVP; nada de pagos ni envíos.
Formato: una tabla en Markdown, lista para agregar a docs/api-pedidos.md.
- Qué revisé: las relaciones que sean las correctas.
- Qué corregí y por qué: en este caso no corregí nada porque la respuesta que me dió fue la correcta.

### Paso 3 · Estructura en Express
- Prompt: Crea las carpetas de rutas, controladores, servicios y validaciones en Express.
- Qué revisé: revisé que la estructura sea la correcta.
- Qué corregí y por qué: corregí la estructura porque estaba creando una carpeta pedidos y dentro de ella las carpetas pedidas en el prompt anterior.

### Paso 4 · Validaciones y errores
- Prompt: Revisa qué se valida en cada endpoint del paso 2 y con qué código HTTP responde.
- Qué revisé: …
- Qué corregí y por qué: …

## Una decisión que tomó el equipo (y no la IA)
…

## Qué skill usaría más y por qué
…