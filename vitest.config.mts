import { defineConfig } from "vitest/config";

// FE-019. Unit tests for pure logic only: packages/* and apps/web/src/lib.
// No DOM environment and no component tests — add those with their own
// decision if they are ever wanted.
export default defineConfig({
  test: {
    environment: "node",
    include: ["packages/**/*.test.ts", "apps/web/src/**/*.test.ts"],
    exclude: ["**/node_modules/**"],
  },
});
