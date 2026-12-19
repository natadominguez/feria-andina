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
El esquema está en [api/schema.sql](api/schema.sql). Se puede volver a ejecutar
para crear las tablas nuevas de usuarios y sesiones en una base existente.

Opcionalmente, carga un producto de ejemplo. La consulta devuelve el ID de la
cooperativa, útil para asociar pedidos:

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

La plantilla [.env.example](.env.example) muestra las variables disponibles.
La API no carga archivos `.env`: define las variables en el proceso que la
inicia, como en los ejemplos siguientes.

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

Prueba el catálogo global en otra terminal, o filtra por nombre:

```powershell
Invoke-RestMethod "http://localhost:3000/productos?pagina=1&nombre=miel"
```

El endpoint responde hasta 20 productos activos por página, incluyendo la
cooperativa de origen de cada producto. `cooperativaId` sigue disponible como
filtro opcional.

## 4. Ejecutar las pruebas

Las dependencias se instalan por paquete, usando sus lockfiles:

```powershell
Set-Location api
npm ci
npm test
npm run typecheck
```

`npm test` compila la API y ejecuta las pruebas. Los tests de integración de
los pedidos y el resumen de ventas necesitan una base de prueba separada. Créala
vacía:

```powershell
createdb -U postgres feria_andina_test
$env:TEST_DATABASE_URL = "postgresql://postgres:CAMBIA_ESTA_CLAVE@localhost:5432/feria_andina_test"
npm run test:integration
```

La suite crea un esquema temporal por caso desde `api/schema.sql` y lo elimina
al finalizar; el usuario de la base necesita permisos para crear y eliminar
esquemas. Si `TEST_DATABASE_URL` no está definida, los casos de integración se
muestran como omitidos al ejecutar `npm test`.

Para las pruebas y el chequeo de tipos del front:

```powershell
Set-Location web
npm ci
npm test
npm run typecheck
```

## 5. Abrir el catálogo web

Con PostgreSQL y la API ya levantados en otra terminal, desde la raíz del
repositorio inicia el front:

```powershell
Set-Location web
npm ci
npm run dev
```

Abre la dirección que muestra Vite (por defecto `http://localhost:5173`). Para
la demo, entra en **Ingresar → Crear cuenta**, elige **Cooperativa** y completa
el formulario. En **Mi cuenta** verás el ID de la cooperativa y podrás agregar,
editar y dar de baja sus productos. En **Catálogo**, se muestran productos de
todas las cooperativas y puedes buscarlos por nombre. Para comprar, cierra la
sesión de cooperativa y crea una cuenta con rol **Comprador**. Los pedidos
incluyen productos de una sola cooperativa; si el stock cambió, se rechazan y
el carrito se conserva. Al volver a **Mi cuenta** como cooperativa, el panel de
ventas muestra los totales por producto y por mes.

El servidor de desarrollo redirige las solicitudes `/api` a la API local en
`http://localhost:3000`.

## Estado actual del front

`web/` incluye una aplicación React para consultar el catálogo, registrar e
iniciar sesión como cooperativa o comprador, buscar productos de todas las
cooperativas, gestionar los productos propios de una cooperativa y consultar
sus ventas por producto y por mes. Los compradores pueden armar y confirmar
pedidos desde el catálogo.

## Limitaciones conocidas de la API

- `GET /productos` está disponible sin sesión.
- Los pedidos creados todavía no están asociados a la cuenta del comprador, por
  lo que no hay historial de compras.
- El contrato completo está en [docs/openapi.yaml](docs/openapi.yaml) y la
  descripción de pedidos en [docs/api-pedidos.md](docs/api-pedidos.md).

## Próximos pasos

Completar las funciones restantes del MVP, como el historial de compras y la
asociación de compradores con sus pedidos. Fuera del MVP, evaluar pagos en
línea, envíos con seguimiento, notificaciones y una app nativa.

## Ayuda rápida

Consulta el [cheatsheet](docs/cheatsheet.md) para los comandos más usados.
