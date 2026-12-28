import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";
import { followNudges } from "./follow-nudges.ts";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");
followNudges();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
