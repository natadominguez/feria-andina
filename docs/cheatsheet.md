# Feria Andina — cheatsheet

Comandos rápidos para desarrollo local. La instalación y ejecución se hacen
desde `api/` o `web/`; no hay paquete npm en la raíz.

## Base de datos y API

Desde la raíz, crea la base y aplica el esquema:

```powershell
createdb -U postgres feria_andina
psql -U postgres -d feria_andina -f api/schema.sql
```

Instala, compila y ejecuta la API:

```powershell
Set-Location api
npm ci
npm run build
$env:DATABASE_URL = "postgresql://postgres:CAMBIA_ESTA_CLAVE@localhost:5432/feria_andina"
npm start
```

Puerto predeterminado: `3000`. Para cambiarlo, define `$env:PORT` antes de
`npm start`.

## Catálogo

```text
GET http://localhost:3000/productos?cooperativaId=1&pagina=1
```

- `cooperativaId`: obligatorio; entero positivo.
- `pagina`: opcional; entero positivo, predeterminado `1`.
- Devuelve hasta 20 productos activos por página, incluyendo `id`, `nombre`,
  `precio`, `stock` y `descripcion` cuando existe.
- Parámetros inválidos: `400` con `{ "error": "..." }`.

## Pedidos

Ejemplo de body:

```json
{
  "cooperativaId": 1,
  "items": [{ "productoId": 1, "cantidad": 2 }]
}
```

La creación usa el precio del catálogo y descuenta stock en una transacción.
Respuestas principales: `201` creado, `400` body inválido, `409` producto
inactivo, ajeno o sin stock. La ruta requiere autenticación; el servidor todavía
no integra middleware para establecer la identidad y actualmente responderá
`401`.

## Pruebas y tipos

```powershell
# API: compila y corre toda la suite
Set-Location api
npm test
npm run typecheck

# API: integración PostgreSQL
createdb -U postgres feria_andina_test
$env:TEST_DATABASE_URL = "postgresql://postgres:CAMBIA_ESTA_CLAVE@localhost:5432/feria_andina_test"
npm run test:integration

# Front
Set-Location web
npm ci
npm test
npm run typecheck
```

Los tests de integración crean y eliminan esquemas temporales; requieren que
`TEST_DATABASE_URL` apunte a una base de prueba y que el usuario pueda crear y
eliminar esquemas. Sin esa variable, la suite general los omite.

## Variables de entorno

| Variable | Uso | Valor predeterminado |
|---|---|---|
| `DATABASE_URL` | Conexión PostgreSQL de la API | Sin valor; obligatoria para iniciar la API |
| `TEST_DATABASE_URL` | Base aislada para pruebas de integración | Sin valor; los tests de integración se omiten |
| `PORT` | Puerto HTTP de la API | `3000` |

El proyecto no carga `.env`; exporta las variables en la terminal que ejecuta los
comandos. No guardes credenciales en el repositorio.
