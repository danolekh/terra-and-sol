import React from "react";
import { createRoot } from "react-dom/client";
import { UploadDashboard } from "./UploadDashboard";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
  <React.StrictMode>
    <UploadDashboard />
  </React.StrictMode>,
);
