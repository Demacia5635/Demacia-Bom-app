/**
 * Unit tests (QX1): `npm test` runs every test once. They live in tests/,
 * mirroring the code (web/x.ts -> tests/web/x.test.ts, shared/x.ts -> tests/shared/x.test.ts,
 * server/x.ts -> tests/server/x.test.ts). src/** and server/** stay included
 * until every area has moved its tests. Pure logic only (no browser, no
 * database), so the tests don't load the website's vite.config.ts.
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts", "server/**/*.test.ts"],
    environment: "node",
  },
});
