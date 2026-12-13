import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  resolve: {
    alias: {
      // Alias @ para o diretório src (import.meta.url no lugar de __dirname, que não existe em ESM)
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  // Tipos de arquivo que o Vite deve tratar como assets estáticos
  assetsInclude: ["**/*.svg", "**/*.csv"],
});
