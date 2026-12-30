import { defineConfig } from '@playwright/test';

const url = 'http://127.0.0.1:4173';
// Signed-in build with a synthetic identity; see tests/account.config.mjs.
const accountUrl = 'http://127.0.0.1:4174/tests/account.html';
const executablePath = process.env.NEXTHARBOR_CHROMIUM_PATH;

export default defineConfig({
  testDir: './tests',
  use: { baseURL: url, launchOptions: executablePath ? { executablePath } : {} },
  webServer: [
    { command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort', url },
    { command: 'npx vite build --config tests/account.config.mjs && npx vite preview --outDir account-fixture --host 127.0.0.1 --port 4174 --strictPort', url: accountUrl },
  ],
});
