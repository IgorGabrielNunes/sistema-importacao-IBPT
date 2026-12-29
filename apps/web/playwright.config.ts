import { defineConfig, devices } from '@playwright/test'

const PORT = 4174

export default defineConfig({
  testDir: 'e2e',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    // Usa um Chromium já instalado, se indicado, em vez do baixado pelo Playwright.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  // Testa o build estático, que é o que vai para produção.
  webServer: {
    command: `pnpm build && pnpm preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
})
