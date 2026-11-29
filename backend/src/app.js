import express from 'express'
import cors from 'cors'
import swaggerUi from 'swagger-ui-express'
import authRoutes from './routes/auth.js'
import candidatosRoutes from './routes/candidatos.js'
import solicitudesRoutes from './routes/solicitudes.js'
import dashboardRoutes from './routes/dashboard.js'
import solicitudRoutes from './routes/solicitud.js'
import extraRoutes from './routes/extra.js'
import documentosRoutes from './routes/documentos.js'
import ofertasRoutes, { publico as portalRoutes } from './routes/ofertas.js'
import postulacionesRoutes from './routes/postulaciones.js'
import iaRoutes from './routes/ia.js'
import { requireAuth } from './security.js'
import { openapi } from './docs/openapi.js'

// La aplicación Express se arma aquí, separada de index.js (que solo la pone a escuchar),
// para poder probarla con supertest sin abrir un puerto.
export function createApp() {
  const app = express()
  app.use(cors())
  app.use(express.json())

  // Documentación OpenAPI / Swagger UI (pública: describe la API, no expone datos).
  app.get('/api/openapi.json', (req, res) => res.json(openapi))
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, {
    customSiteTitle: 'SIGMA-Aqua · API',
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none', tagsSorter: 'alpha', deepLinking: true },
  }))

  app.use('/api/auth', authRoutes)
  // Formulario público de solicitud (app solicitud/): no requiere sesión.
  app.use('/api/solicitud', solicitudRoutes)
  // Portal público de empleos: ofertas publicadas y postulación con CV, sin sesión.
  app.use('/api/publico', portalRoutes)
  app.use('/api', requireAuth)
  app.use('/api/ofertas', ofertasRoutes)
  app.use('/api/postulaciones', postulacionesRoutes)
  app.use('/api/extra', extraRoutes)
  app.use('/api/candidatos', candidatosRoutes)
  app.use('/api/solicitudes', solicitudesRoutes)
  app.use('/api/dashboard', dashboardRoutes)
  app.use('/api/documentos', documentosRoutes)
  app.use('/api/ia', iaRoutes)

  app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' })
  })

  // Errores 4xx: mensaje pensado para el usuario. Errores 500: el detalle (rutas, SQL, etc.)
  // queda solo en el log del servidor y al cliente se le responde un mensaje genérico.
  app.use((err, req, res, next) => {
    const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500
    if (status >= 500) console.error(err)
    res.status(status).json({ error: status >= 500 ? 'Error interno del servidor' : (err.message || 'Solicitud inválida') })
  })

  return app
}
