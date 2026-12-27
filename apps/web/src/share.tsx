// First, because it changes how the schemas in the other files are made.
import "./no-generated-code.ts";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SharedPage } from "./components/shared-page.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("The shared page has no #root");
createRoot(root).render(
  <StrictMode>
    <SharedPage />
  </StrictMode>,
);
