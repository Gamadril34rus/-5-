import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: here,
  base: "./",
  plugins: [tailwindcss(), react()],
  resolve: { alias: { "@": resolve(here, "src") } },
  build: { outDir: resolve(here, "../android/app/src/main/assets/public"), emptyOutDir: true, sourcemap: false, target: "es2020" },
});
