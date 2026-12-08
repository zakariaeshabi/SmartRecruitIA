import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  timeout: 120000,
  expect: { timeout: 15000 },
  workers: 1,
  reporter: [
    ["list"],
    ["html", { outputFolder: "../.smartrecruit/ui-report", open: "never" }],
  ],
  outputDir: "../.smartrecruit/ui-results",
  use: {
    actionTimeout: 15000,
    baseURL: "http://127.0.0.1:5173",
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
