import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

const PORT = Number(process.env.PORT ?? 4173)

/** 아티팩트 빌드만 따로 본다 */
export default defineConfig({
  ...base,
  testDir: 'e2e-hosted',
  webServer: {
    command: `npm run build:hosted && npm run preview -- --mode hosted --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
})
