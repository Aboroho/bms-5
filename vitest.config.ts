import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "src"), "@tests": path.resolve(__dirname, "tests") },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/helpers/setup.ts"],
    include: ["tests/{unit,integration,ui}/**/*.{test,spec}.{ts,tsx}"],
    coverage: { reporter: ["text", "lcov"], include: ["src/modules/**/domain/**/*.ts"] },
  },
});
