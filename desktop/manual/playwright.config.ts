import { defineConfig } from '@playwright/test';

// Grabación de los videos del manual: cada capítulo es un "test" que maneja la app real
// y deja su video terminado en manual/salida/videos.
export default defineConfig({
  testDir: './capitulos',
  timeout: 30 * 60_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [['list']],
  outputDir: './salida/playwright',
});
