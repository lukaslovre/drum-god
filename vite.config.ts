import { defineConfig } from "vitest/config";

export default defineConfig({
  server: { port: 5199, strictPort: true },
  // lab.html is the temporary sound lab (pick trap sound variants by ear).
  build: { rollupOptions: { input: { main: "index.html", lab: "lab.html" } } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
