import { defineConfig } from "@playwright/test";

const SERVER_TESTS = ["tryons.spec.ts", "access.spec.ts", "whole.spec.ts"];
// Not real keys. The tests talk to the stand-ins in tests/fake-*.ts, never to Clothsy or Upstash.
const FAKE = {
  CLOTHSY_API_KEY: "test-key",
  CLOTHSY_BASE_URL: "http://127.0.0.1:3199/api/v1",
  KV_REST_API_URL: "http://127.0.0.1:3198",
  KV_REST_API_TOKEN: "test-token",
  LIVE_TRYON_LIMIT: "2",
  ACCESS_CODE: "Test-Code-1",
};

const PHONE = { hasTouch: true, isMobile: true };

const serve = (port: number, env: Record<string, string>, command = "") => ({
  command: `${command}npm run start -- -p ${port}`,
  url: `http://localhost:${port}`,
  reuseExistingServer: false,
  env,
});

export default defineConfig({
  testDir: "./tests",
  timeout: 15_000,
  fullyParallel: true,
  use: {
    actionTimeout: 5_000,
    // Live try-ons are off here, as on a site without the settings.
    baseURL: "http://localhost:3101",
    // Set CHROMIUM_PATH to use a browser that is already installed.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    // What a phone browser leaves of a 390 x 844 screen.
    { name: "phone", testIgnore: SERVER_TESTS, use: { ...PHONE, viewport: { width: 390, height: 664 } } },
    {
      name: "small phone",
      testIgnore: SERVER_TESTS,
      use: { ...PHONE, viewport: { width: 320, height: 520 } },
    },
    { name: "desktop", testIgnore: SERVER_TESTS, use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "server",
      testMatch: SERVER_TESTS,
      // They share the stand-ins, so one after the other.
      workers: 1,
      fullyParallel: false,
      use: { baseURL: "http://localhost:3100" },
    },
  ],
  // They start one after the other, so the later ones use the finished build.
  webServer: [
    serve(3100, FAKE, "npm run build && "),
    serve(3101, { ...FAKE, CLOTHSY_API_KEY: "" }),
    serve(3102, { ...FAKE, LIVE_TRYON_LIMIT: "" }),
    serve(3105, { ...FAKE, KV_REST_API_TOKEN: "" }),
    serve(3103, { ...FAKE, ACCESS_CODE: "" }),
    serve(3104, { ...FAKE, ACCESS_CODE: "short" }),
  ],
});
