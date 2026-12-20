import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { parseLocation } from "./i18n/index.js";

const rootElement = document.getElementById("root");
const { page } = parseLocation(window.location.pathname, window.location.hash);

const appTree = (
  <StrictMode>
    <App />
  </StrictMode>
);

if (
  rootElement.hasChildNodes() &&
  (page === "landing" || page === "privacy" || page === "terms")
) {
  hydrateRoot(rootElement, appTree);
} else {
  createRoot(rootElement).render(appTree);
}
