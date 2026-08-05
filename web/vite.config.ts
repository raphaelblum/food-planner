import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base './' ist Pflicht: hinter dem HA-Ingress liegt die App unter einem
// Pfad-Präfix, das erst zur Laufzeit feststeht (WF-001).
export default defineConfig({
  root: __dirname,
  base: "./",
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true },
  server: {
    port: Number(process.env.PORT ?? 5173),
    proxy: { "/api": "http://localhost:8099" },
  },
});
