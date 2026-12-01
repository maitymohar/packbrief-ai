import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    ...devices["Desktop Chrome"],
    viewport: { width: 1600, height: 1000 },
  },
  webServer: {
    // Builds the production app and serves it in demo (mock) mode, so no API key is used.
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: { PACKBRIEF_FORCE_MOCK: "1", PACKBRIEF_MOCK_DELAY_MS: "200" },
  },
});
