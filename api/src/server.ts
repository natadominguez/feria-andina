import { crearApp } from "./app.js";
import { crearPool } from "./db.js";

const puerto = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
  throw new Error("PORT debe ser un puerto válido.");
}

const pool = crearPool();
const app = crearApp(pool);

app.listen(puerto, () => {
  console.log(`API escuchando en el puerto ${puerto}.`);
});
