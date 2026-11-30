import './env.js'
import { initDb } from './db.js'
import { createApp } from './app.js'

initDb()

const app = createApp()
const PORT = process.env.PORT || 3001
app.listen(PORT, () => {
  console.log(`API AquaChile escuchando en http://localhost:${PORT}`)
  console.log(`Documentación Swagger en http://localhost:${PORT}/api/docs`)
})
