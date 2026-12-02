import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Sandboxes may ship a preinstalled Chromium whose revision differs from this Playwright version.
const PREINSTALLED_CHROMIUM = '/opt/pw-browsers/chromium';
const executablePath =
  process.env['PW_CHROMIUM_PATH'] ?? (existsSync(PREINSTALLED_CHROMIUM) ? PREINSTALLED_CHROMIUM : undefined);

export default defineConfig({
  testDir: './e2e',
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4300',
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } } }],
  webServer: {
    command: 'npx -y serve -s dist/lista-mercado/browser -l 4300',
    url: 'http://localhost:4300',
    reuseExistingServer: false,
  },
});
