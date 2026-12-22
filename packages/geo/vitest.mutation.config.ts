// The test files of the mutation lane. It takes each test of the package.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // Each property test has one fixed seed. Thus each mutant sees the same cases.
    setupFiles: ["./fast-check.config.ts"],
    // The clock of the lane (`timeoutMS` and `dryRunTimeoutMinutes`) stops a mutant. The added code of Stryker makes each test slower.
    testTimeout: 120_000,
  },
});
