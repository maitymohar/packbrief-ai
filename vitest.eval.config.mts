import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Accuracy eval: one real AI call per sample product. See tests/eval/accuracy.test.ts.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: {
    include: ["tests/eval/**/*.test.ts"],
    environment: "node",
    testTimeout: 600_000,
    fileParallelism: false,
  },
});
