import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import { useStore } from "./store";
import "./index.css";

// Native desktop window: suppress the Chromium right-click menu everywhere.
document.addEventListener("contextmenu", (event) => event.preventDefault());

if (import.meta.env.DEV) {
  (window as Window & { __msduStore?: typeof useStore }).__msduStore = useStore;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
