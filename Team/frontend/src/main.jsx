import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { DexProvider } from "./lib/dex-context";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <DexProvider>
      <App />
    </DexProvider>
  </StrictMode>
);
