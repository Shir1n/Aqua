// Carga backend/.env. Se importa PRIMERO en index.js: los imports se evalúan en orden, así los módulos
// que leen variables al cargarse (como carpetas.js con AQUA_CARPETAS_DIR) ya las encuentran.
import { loadEnvFile } from 'node:process'

try { loadEnvFile(new URL('../.env', import.meta.url)) } catch (error) { if (error.code !== 'ENOENT') throw error }
