import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    // Cada archivo de prueba corre en su propio proceso con su propia carpeta de datos temporal.
    pool: 'forks',
    setupFiles: ['./test/setup.js'],
    testTimeout: 20000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      // index.js solo pone la app a escuchar y env.js solo carga backend/.env; la app se prueba completa vía createApp().
      exclude: ['src/index.js', 'src/env.js'],
      reporter: ['text', 'html', 'json-summary', 'lcov'],
      reportsDirectory: './coverage',
      thresholds: { lines: 85 },
    },
  },
})
