import { defineConfig } from "vitest/config";

export default defineConfig({
  // PGlite start-up + migrations take a few seconds per test under parallel load.
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 30_000, hookTimeout: 30_000 },
});
