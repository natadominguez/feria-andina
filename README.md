# Manos de la Quebrada

Proyecto para la cooperativa **Manos de la Quebrada**: una API de catálogo y
pedidos, junto con módulos de interfaz React/TypeScript para consultar
productos. El objetivo es facilitar la gestión de sus productos, stock y
pedidos.

## Requisitos

- Git
- Node.js 20 o superior y npm
- PostgreSQL

El repositorio no tiene un `package.json` en la raíz: instala y ejecuta cada
paquete desde `api/` o `web/`.

## 1. Clonar el repositorio

```sh
git clone https://github.com/natadominguez/feria-andina.git
cd feria-andina
```

## 2. Crear la base de datos de desarrollo

Crea una base vacía y aplica el esquema. En una instalación de PostgreSQL que
requiera el usuario `postgres`, desde la raíz del repositorio:

```sh
createdb -U postgres feria_andina
psql -U postgres -d feria_andina -f api/schema.sql
```

Si tu usuario o instalación son distintos, adapta los parámetros de conexión.
El esquema está en [api/schema.sql](api/schema.sql).

Opcionalmente, carga un producto de ejemplo. La consulta devuelve el ID de la
cooperativa para usarlo en la siguiente sección:

```sql
WITH cooperativa AS (
  INSERT INTO cooperativas (nombre)
  VALUES ('Manos de la Quebrada')
  RETURNING id
)
INSERT INTO productos (cooperativa_id, nombre, descripcion, precio, stock)
SELECT id, 'Miel de la quebrada', 'Miel artesanal', 1250.00, 10
FROM cooperativa
RETURNING cooperativa_id;
```

## 3. Instalar y arrancar la API

En PowerShell, desde la raíz del repositorio:

```powershell
Set-Location api
npm ci
npm run build
$env:DATABASE_URL = "postgresql://postgres:CAMBIA_ESTA_CLAVE@localhost:5432/feria_andina"
npm start
```

Reemplaza el usuario y la clave por los de tu PostgreSQL. `DATABASE_URL` debe
estar definida en el proceso que inicia la API; el proyecto no carga archivos
`.env`. No compartas ni subas credenciales. La API escucha en el puerto `3000`
por defecto; puedes definir `PORT` antes de `npm start` para usar otro.

Con el ID de cooperativa devuelto al cargar el producto, prueba el catálogo en
otra terminal:

```powershell
Invoke-RestMethod "http://localhost:3000/productos?cooperativaId=1&pagina=1"
```

Reemplaza `1` si la inserción devolvió otro ID. El endpoint responde hasta 20
productos activos por página.

## 4. Ejecutar las pruebas

Las dependencias se instalan por paquete, usando sus lockfiles:

```powershell
Set-Location api
npm ci
npm test
npm run typecheck
```

`npm test` compila la API y ejecuta las pruebas. Los tests de integración de
`POST /pedidos` necesitan una base de prueba separada. Créala vacía:

```powershell
createdb -U postgres feria_andina_test
$env:TEST_DATABASE_URL = "postgresql://postgres:CAMBIA_ESTA_CLAVE@localhost:5432/feria_andina_test"
npm run test:integration
```

La suite crea un esquema temporal por caso desde `api/schema.sql` y lo elimina
al finalizar; el usuario de la base necesita permisos para crear y eliminar
esquemas. Si `TEST_DATABASE_URL` no está definida, los tres casos de integración
se muestran como omitidos al ejecutar `npm test`.

Para las pruebas y el chequeo de tipos del front:

```powershell
Set-Location web
npm ci
npm test
npm run typecheck
```

## Estado actual del front

`web/` contiene tipos, store, hooks, catálogo y componentes, además de pruebas.
Actualmente no incluye `index.html`, un punto de entrada como `src/main.tsx` ni
scripts `dev`/`build`; por eso todavía no se puede levantar una aplicación web en
el navegador con este repositorio. Sus pruebas y el chequeo de tipos sí se
pueden ejecutar con los comandos anteriores.

## Limitaciones conocidas de la API

- `GET /productos` está disponible sin sesión.
- Las rutas de pedidos y productores requieren `req.usuario`. El servidor actual
  no integra un middleware de autenticación, así que las rutas protegidas
  responden `401` al ejecutarlas con `npm start`. Las pruebas inyectan una
  identidad de prueba.
- El login de cooperativas y compradores, el panel de ventas y el flujo de
  pedidos de punta a punta todavía están pendientes.
- El contrato completo está en [docs/openapi.yaml](docs/openapi.yaml) y la
  descripción de pedidos en [docs/api-pedidos.md](docs/api-pedidos.md).

## Próximos pasos

Completar las funciones del MVP —autenticación simple para cooperativas y
compradores, gestión de productos y stock, y panel de ventas— y, fuera del MVP,
evaluar pagos en línea, envíos con seguimiento, notificaciones y una app nativa.

## Ayuda rápida

Consulta el [cheatsheet](docs/cheatsheet.md) para los comandos más usados.
