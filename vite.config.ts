import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  optimizeDeps: { include: ["tone"] }, // loaded on demand; pre-bundle so dev does not reload mid-game
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ["shared/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
  },
});
