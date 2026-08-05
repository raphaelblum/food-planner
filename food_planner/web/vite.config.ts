import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base './' is required: behind the HA ingress the app lives under a path
// prefix that's only known at runtime (WF-001).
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
