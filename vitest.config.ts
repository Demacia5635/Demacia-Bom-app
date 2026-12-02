/**
 * Unit tests (QX1): `npm test` runs every src/**\/*.test.ts and
 * server/**\/*.test.ts once. Pure logic only (no browser, no database), so the
 * tests don't load the website's vite.config.js.
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
    environment: "node",
  },
});
