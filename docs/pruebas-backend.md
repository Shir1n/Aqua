# Pruebas del backend

Pruebas unitarias y de integración de la API (Node.js + Express) con **Vitest**, **supertest** y cobertura **v8**.

> Resultados completos de backend y frontend, cobertura por archivo y limitaciones: [Informe de pruebas](informe-de-pruebas.md).

## Cómo ejecutarlas

```bash
cd backend
npm install
npm test               # corre todas las pruebas
npm run test:coverage  # pruebas + reporte de cobertura (falla si las líneas bajan de 85 %)
```

El reporte HTML queda en `backend/coverage/index.html` (la carpeta está ignorada por git).

## Cómo están aisladas

- Cada archivo de prueba corre en su propio proceso y usa una **carpeta de datos temporal**
  (`AQUA_DATA_DIR`, ver `test/setup.js`): base SQLite, carpetas de CV y temporales se crean ahí
  y se borran al terminar. **Nunca se toca `backend/data`.**
- La base se crea con el seed (datos ficticios: 4 usuarios, 5 candidatos, 5 solicitudes, 4 ofertas).
- El correo se simula (`vi.mock`): no se contacta ningún servidor SMTP.
- `JWT_SECRET` de prueba fijo; los CV son PDF mínimos ficticios.
- Las peticiones HTTP se hacen contra la app real (`createApp()` de `src/app.js`) con supertest, sin abrir puertos.

## Qué se prueba

| Archivo | Cubre |
|---|---|
| `auth.test.js` | Login y JWT (HS256, `sub`, `rol`, `jti`, 12 h), token adulterado / otra clave / `alg: none` / vencido / emisor ajeno, logout que invalida el token, cuenta desactivada, permisos 403, perfil, cambio de contraseña (cierra otras sesiones), registro con código por correo, límites 429, `JWT_SECRET` obligatoria en producción |
| `ofertas.test.js` | Validaciones de oferta, crear / editar / publicar / despublicar / eliminar con permisos, portal público (búsqueda y filtros por familia y modalidad, detalle), postulación con CV: validaciones, formato de archivo, carpeta privada creada, duplicados 409, límite 429 |
| `postulaciones.test.js` | Listado con filtros, detalle, descarga del CV solo con sesión y auditada, cambio de estado, derivar a evaluación (crea solicitud con carpeta y CV copiado) |
| `candidatos.test.js` | CRUD de candidatos con permisos, historial, borrado de carpetas al eliminar |
| `solicitudes.test.js` | Listado y filtros, crear solicitud (carpeta, plantillas, Excel prellenado), adjuntar / reemplazar documentos, cambios de estado Pendiente → En proceso → Finalizada, reglas del Evaluador, evaluación borrador y final escrita en el informe Excel |
| `extra.test.js` | Agenda, recordatorios, notificaciones, dashboard y estadísticas, administración de usuarios, auditoría, respaldo SQLite, 404 y 500 en JSON, Swagger y comparación de rutas documentadas vs. reales |
| `solicitud-publica.test.js` | Formulario público de solicitud: validaciones, carpeta completa, notificaciones, avisos por correo, límite 429 |
| `email.test.js` | Configuración SMTP, escapado de HTML, destinatarios rechazados, avisos de nueva solicitud |
| `carpetas-informe.test.js` | Carpetas (protección contra rutas fuera de `data/`), plantillas por familia, antecedentes sugeridos |

## Resultado

177 pruebas en 11 archivos, todas aprobadas (incluye las del asistente de IA).

| Métrica | Cobertura |
|---|---|
| Líneas | **96,19 %** |
| Sentencias | 94,6 % |
| Funciones | 97,88 % |
| Ramas | 86,75 % |

Se excluye `src/index.js`, que solo pone la app a escuchar en un puerto; la app completa se prueba a través de `createApp()`.
