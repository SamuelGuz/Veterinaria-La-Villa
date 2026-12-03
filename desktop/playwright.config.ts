import { defineConfig } from '@playwright/test';

export default defineConfig({
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results',
  projects: [
    // Lógica del proceso principal sin abrir Electron
    { name: 'unit', testDir: './tests' },
    // La app real (Electron) de punta a punta
    { name: 'e2e', testDir: './e2e' },
  ],
});
