import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Live smoke tests: call the real Claude / Gemini / OpenAI APIs with the demo artwork.
// Uses the keys from .env.local. Each run costs a few API calls.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: {
    include: ["tests/live/**/*.test.ts"],
    environment: "node",
    testTimeout: 300_000,
    hookTimeout: 60_000,
  },
});
