// Se ejecuta antes de cada archivo de prueba, antes de importar el código de la app.
// Todo lo que escribe la app (base SQLite, carpetas de CV, temporales) va a una carpeta
// temporal propia del archivo: las pruebas nunca tocan backend/data.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'sigma-aqua-test-'))
process.env.AQUA_DATA_DIR = dir
process.env.JWT_SECRET = 'clave-solo-para-pruebas-automaticas-0123456789'
process.env.NODE_ENV = 'test'
delete process.env.SMTP_HOST
delete process.env.ADMIN_NOTIFICATION_EMAIL

// Los mensajes de la app (contraseñas iniciales, errores esperados) no ensucian el reporte.
vi.spyOn(console, 'log').mockImplementation(() => {})
vi.spyOn(console, 'warn').mockImplementation(() => {})
vi.spyOn(console, 'error').mockImplementation(() => {})

afterAll(async () => {
  try { (await import('../src/db.js')).db.close() } catch { /* el archivo no usó la base */ }
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})
