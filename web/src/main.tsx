import "./fonts.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./tokens.css";
import "./design/design.css";
import { Gallery } from "./Gallery";
import App from "./App";
import { nativeFeel } from "./app/native";

nativeFeel();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {location.hash.startsWith("#board=") ? <Gallery name={decodeURIComponent(location.hash.slice(7))} /> : <App />}
  </StrictMode>,
);
