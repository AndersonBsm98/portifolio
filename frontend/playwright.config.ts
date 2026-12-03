import { defineConfig, devices } from "@playwright/test";
import { VIEWPORTS } from "./tests/viewports";

/**
 * Modo da API nos testes:
 * - padrão: mock (VITE_API_MODE=mock, sem backend);
 * - real: E2E_API=real (ou --project=real) usa o backend local (VITE_API_MODE=http).
 */
const isReal =
  process.env.E2E_API === "real" ||
  process.argv.some((arg) => arg === "--project=real" || arg === "real");
if (isReal) process.env.E2E_API = "real";

// channel "chromium": usa o build completo do Chromium em modo headless novo (dispensa o
// chromium-headless-shell; npx playwright install chromium instala os dois).
const PORT = 5173;
const BASE_URL = `http://localhost:${PORT}`;

/** Pastas de testes do Playwright (Vitest cuida de tests/unit). */
const TEST_DIRS = /tests[\\/](e2e|a11y|visual|contract|perf)[\\/].*\.spec\.ts$/;
/** Testes de contrato só rodam contra o backend real. */
const ONLY_REAL = /tests[\\/]contract[\\/]/;
/** Visual, performance e contrato: só Chromium. */
const CHROMIUM_ONLY = /tests[\\/](contract|visual|perf)[\\/]/;
/** Projeto real: fluxos E2E e contrato. */
const REAL_DIRS = /tests[\\/](e2e|contract)[\\/].*\.spec\.ts$/;

export default defineConfig({
  testDir: "./tests",
  testMatch: TEST_DIRS,
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: BASE_URL,
    viewport: VIEWPORTS["1440x900"],
    locale: "pt-BR",
    trace: "retain-on-failure",
  },
  metadata: { viewports: VIEWPORTS },
  projects: [
    {
      name: "chromium",
      testIgnore: ONLY_REAL,
      use: { ...devices["Desktop Chrome"], channel: "chromium", viewport: VIEWPORTS["1440x900"] },
    },
    {
      name: "firefox",
      testIgnore: CHROMIUM_ONLY,
      use: { ...devices["Desktop Firefox"], viewport: VIEWPORTS["1440x900"] },
    },
    {
      name: "webkit",
      testIgnore: CHROMIUM_ONLY,
      use: { ...devices["Desktop Safari"], viewport: VIEWPORTS["1440x900"] },
    },
    {
      // Backend real em http://localhost:8000 (E2E_API=real, VITE_API_MODE=http).
      name: "real",
      testMatch: REAL_DIRS,
      use: { ...devices["Desktop Chrome"], channel: "chromium", viewport: VIEWPORTS["1440x900"] },
      metadata: { E2E_API: "real" },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_API_MODE: isReal ? "http" : "mock",
      E2E_API: isReal ? "real" : "mock",
    },
  },
});
