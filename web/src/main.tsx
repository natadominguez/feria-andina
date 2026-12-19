import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { App } from "./App";
import { store } from "./store";

const elementoRaiz = document.getElementById("root");

if (!elementoRaiz) {
  throw new Error("No se encontró el elemento raíz de la aplicación.");
}

createRoot(elementoRaiz).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);
