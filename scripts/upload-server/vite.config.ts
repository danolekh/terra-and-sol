import { fileURLToPath } from "node:url";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(here, "client"),
  base: "/admin/upload/",
  plugins: [react()],
  // The upload dashboard never gets built; we only run it via vite dev
  // middleware. Disable HMR overlay to keep the dev UX simple.
  server: {
    hmr: { overlay: false },
  },
  resolve: {
    alias: {
      "#": path.resolve(here, "../../src"),
    },
  },
});
