import { defineConfig, devices } from "@playwright/test";

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const demoVideoSize =
  process.env.PLAYWRIGHT_DEMO_RECORDING === "1"
    ? { width: 1920, height: 1080 }
    : undefined;
const launchOptions = {
  ...(process.env.PLAYWRIGHT_SLOW_MO ? { slowMo: 1200 } : {}),
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
  ...(executablePath ? { executablePath } : {}),
};

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "off",
    video: "on",
    ...devices["Desktop Chrome"],
    ...(demoVideoSize
      ? {
          viewport: demoVideoSize,
          video: { mode: "on" as const, size: demoVideoSize },
        }
      : {}),
    launchOptions,
  },
  webServer: {
    command: "npm run dev",
    url: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_AUTH_MODE: "local",
      VITE_API_BASE_URL:
        process.env.E2E_API_BASE_URL ?? "http://localhost:3000/api/v1",
    },
  },
});
