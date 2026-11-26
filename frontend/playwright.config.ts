import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run the real backend against a dedicated MongoDB database
 * (seeded fresh before the run) and the Vite dev server. Nothing is mocked.
 *
 *   E2E_MONGODB_URI   MongoDB to use (default mongodb://127.0.0.1:27017/planora_e2e — it is dropped and re-seeded!)
 *   PW_CHANNEL        optional browser channel, e.g. "chrome" to use an installed Google Chrome
 */
const API_PORT = 4100;
const WEB_PORT = 5174;
const MONGODB_URI = process.env.E2E_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/planora_e2e';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } }],
  webServer: [
    {
      command: 'npx tsx src/server.ts',
      cwd: '../backend',
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'development',
        PORT: String(API_PORT),
        MONGODB_URI,
        CLIENT_URL: `http://localhost:${WEB_PORT}`,
        JWT_ACCESS_SECRET: 'e2e-access-secret-e2e-access-secret-0123456789',
        JWT_REFRESH_SECRET: 'e2e-refresh-secret-e2e-refresh-secret-0123456789',
        BCRYPT_ROUNDS: '8',
        LOG_LEVEL: 'warn',
        DEADLINE_CHECK_INTERVAL_MS: '0',
        // Uploads/email intentionally unconfigured: the UI must report that honestly.
        CLOUDINARY_CLOUD_NAME: '',
        SMTP_HOST: '',
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_DEV_API_PROXY: `http://localhost:${API_PORT}` },
    },
  ],
});
