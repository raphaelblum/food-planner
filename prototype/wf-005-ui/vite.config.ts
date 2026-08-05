import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base './' wie in der echten App (HA-Ingress, WF-001)
export default defineConfig({
  base: "./",
  plugins: [react()],
});
