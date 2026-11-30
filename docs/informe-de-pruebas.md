# Informe de pruebas

**Proyecto:** SIGMA-Aqua · Evaluación Parcial N° 3 (DSY1104, Desarrollo Fullstack II)
**Versión evaluada:** rama `main`, commit `3e16ce7` (29-11-2026)
**Entorno:** Node.js v24.16.0 · npm 11.13.0 · Windows 11

Este informe reúne la evidencia de calidad de software que pide la pauta (punto 10): pruebas unitarias
y funcionales de **frontend** y **backend**, con cobertura de líneas **medida por separado** y
superior al 85 % en cada proyecto, con los comandos para reproducirla y los reportes generados.

## 1. Resumen

| Proyecto | Archivos de prueba | Pruebas | Líneas | Sentencias | Funciones | Ramas |
|---|---:|---:|---:|---:|---:|---:|
| **Backend** (Node.js + Express + SQLite) | 11 | 177 | **96,19 %** ✅ | 94,6 % | 97,88 % | 86,75 % |
| **Frontend** (React + TypeScript) | 27 | 147 | **92,8 %** ✅ | 89,05 % | 85,2 % | 79,49 % |
| *Umbral de la pauta* | | | *≥ 85 %* | | | |

- **Todas las pruebas pasan** (177 en backend y 147 en frontend).
- La métrica exigida (**líneas de código**) supera el 85 % en ambos proyectos. Los comandos de cobertura
  están configurados con `thresholds: { lines: 85 }`: si la cobertura de líneas bajara de ese valor,
  el comando termina con error.
- Las cifras de sentencias, funciones y ramas se informan por transparencia.

## 2. Cómo reproducir

Requisitos: Node.js 24 o superior (el backend usa `node:sqlite`).

```bash
# 1. Dependencias
npm ci --prefix backend
npm ci --prefix frontend

# 2. Backend: pruebas + cobertura
cd backend
npm test                 # solo pruebas
npm run test:coverage    # pruebas + cobertura (falla si las líneas bajan de 85 %)

# 3. Frontend: pruebas + cobertura
cd ../frontend
npm run test:run         # solo pruebas
npm run test:coverage    # pruebas + cobertura (falla si las líneas bajan de 85 %)
```

No hace falta configurar `.env`, levantar servidores ni tener claves: las pruebas son autocontenidas.

### Reportes generados

| Proyecto | Reporte HTML (navegable) | Otros formatos |
|---|---|---|
| Backend | `backend/coverage/index.html` | `coverage-summary.json`, `lcov.info` |
| Frontend | `frontend/coverage/index.html` | `coverage-summary.json`, `lcov.info` |

Las carpetas `coverage/` se generan al ejecutar el comando y están excluidas de git. Como evidencia
versionada, la salida de texto de ambas ejecuciones se guardó en:

- [`docs/evidencias/cobertura-backend.txt`](evidencias/cobertura-backend.txt)
- [`docs/evidencias/cobertura-frontend.txt`](evidencias/cobertura-frontend.txt)

## 3. Herramientas

| Herramienta | Uso | Backend | Frontend |
|---|---|:---:|:---:|
| Vitest 5 | Ejecutor de pruebas | ✅ | ✅ |
| `@vitest/coverage-v8` | Cobertura de líneas, sentencias, funciones y ramas | ✅ | ✅ |
| supertest 7 | Peticiones HTTP reales contra la API (sin abrir un puerto) | ✅ | |
| React Testing Library 16 | Pruebas funcionales de interfaz | | ✅ |
| user-event 14 | Interacción como una persona: escribir, elegir, hacer clic, teclado, subir archivos | | ✅ |
| jest-dom 7 + jsdom 30 | Aserciones sobre el DOM y entorno de navegador | | ✅ |

## 4. Cómo están aisladas las pruebas

**Backend**
- Cada archivo de prueba corre en su propio proceso con una **carpeta de datos temporal**
  (`AQUA_DATA_DIR`, ver `backend/test/setup.js`): base SQLite, carpetas de CV y temporales se crean ahí y se
  borran al terminar. **Nunca se toca `backend/data`.**
- La base se crea con los datos ficticios de ejemplo del propio sistema.
- Las peticiones se hacen contra la aplicación real (`createApp()` de `src/app.js`).
- El correo (nodemailer) y el modelo de IA se **simulan**: no se contacta ningún servidor externo ni se necesita clave.
- `JWT_SECRET` de prueba fija; los CV son PDF mínimos ficticios.

**Frontend**
- Se simula `fetch` con un servidor falso por método y ruta (`frontend/src/test/api-falsa.tsx`). Las páginas
  usan el `api.ts` real, así se verifica **qué se envía** (cuerpo, cabecera `Authorization: Bearer <JWT>`, `FormData`
  con el CV) y cómo reacciona la interfaz a respuestas 400, 401, 403, 404, 409 y 500.
- Se usan el router y la sesión reales (`MemoryRouter` y `AuthProvider`); `App.test.jsx` monta la aplicación completa.

Todos los datos y archivos son **ficticios**.

## 5. Cobertura de los puntos que exige la pauta

| Punto de la pauta (10.b) | Backend | Frontend |
|---|---|---|
| Login y autorización | `auth.test.js`: JWT válido, adulterado, vencido, cerrado; permisos por rol (403) | `App.test.jsx`: login, rutas y menú por rol, cierre de sesión ante 401 o al vencer el JWT; `session.test.ts` |
| Publicación y filtrado de ofertas | `ofertas.test.js`: crear, editar, publicar, despublicar; búsqueda y filtros del portal | `OfertasPage.test.jsx`, `OfertaFormPage.test.jsx`, `PortalPage.test.jsx`, `OfertaPublicaPage.test.jsx` |
| Postulación y adjunto de CV | `ofertas.test.js` (postular, carpeta privada, formato y duplicados), `postulaciones.test.js` (descarga del CV solo con sesión) | `PostularPage.test.jsx`, `Postulaciones.test.jsx` |
| Validaciones | Cada ruta valida y responde 400 con su mensaje | Formularios de candidato, solicitud, oferta, postulación, registro y usuarios |
| Cambio de estados | `solicitudes.test.js`: Pendiente → En proceso → Finalizada y reglas por rol | `Extra.test.jsx` (Kanban: selector y arrastre, con reversión si el backend rechaza), `Postulaciones.test.jsx` |
| Flujo integrado | `solicitudes.test.js`, `postulaciones.test.js`: postulación → derivar → solicitud → evaluación escrita en el Excel → cierre | `App.test.jsx`, `SolicitudFormPage.test.jsx` |
| Documentación de la API | `extra.test.js` compara las rutas de Express con las documentadas en Swagger | |
| Asistente de IA | `ia.test.js`, `ia-rutas.test.js` | `AsistenteIA.test.jsx` |

## 6. Detalle del backend

### Pruebas por archivo

| Archivo de prueba | Pruebas | Qué verifica |
|---|---:|---|
| `test/auth.test.js` | 24 | Login y JWT (HS256, `sub`, `rol`, `jti`, 12 h); token adulterado, vencido, con otra clave o `alg: none`; logout que invalida el token; permisos 403; perfil, cambio de contraseña y registro con código por correo; límites 429 |
| `test/candidatos.test.js` | 5 | CRUD de candidatos con permisos, historial y borrado de carpetas |
| `test/carpetas-informe.test.js` | 10 | Carpetas (protección contra rutas fuera de `data/`), plantillas por familia y antecedentes sugeridos |
| `test/email.test.js` | 9 | Configuración SMTP, escapado de HTML, destinatarios rechazados y avisos de nueva solicitud (nodemailer simulado) |
| `test/extra.test.js` | 18 | Agenda y recordatorios, notificaciones, dashboard y estadísticas, administración de usuarios, auditoría, respaldo SQLite, errores 404 y 500 genérico, Swagger y comparación de rutas documentadas con las reales |
| `test/ia-rutas.test.js` | 8 | Rutas del asistente de IA: análisis, consulta y revisión humana obligatoria |
| `test/ia.test.js` | 30 | Asistente de IA: anonimización del CV (no se envían nombre, correo, RUT ni teléfono), construcción del prompt, análisis con Anthropic y con Gemini (clientes simulados), validación del esquema de la respuesta, lectura del texto del CV y configuración del proveedor |
| `test/ofertas.test.js` | 31 | Validaciones de oferta; crear, editar, publicar, despublicar y eliminar con permisos; portal público (búsqueda y filtros por familia y modalidad); postulación con CV, carpeta privada, duplicados y límite 429 |
| `test/postulaciones.test.js` | 14 | Listado con filtros, detalle, descarga del CV solo con sesión, cambios de estado, derivar a evaluación (también con el CV perdido en disco) |
| `test/solicitud-publica.test.js` | 7 | Formulario público de solicitud: validaciones, carpeta, notificaciones, avisos por correo y límite 429 |
| `test/solicitudes.test.js` | 21 | Listado y filtros; crear solicitud con carpeta y Excel prellenado; documentos; estados Pendiente → En proceso → Finalizada; reglas del Evaluador; evaluación borrador y final escrita en el informe |
| **Total** | **177** | |

### Cobertura por archivo

| Archivo | Líneas | Sentencias | Funciones | Ramas |
|---|---:|---:|---:|---:|
| `src/app.js` | 100 % | 100 % | 100 % | 90,9 % |
| `src/asincrono.js` | 100 % | 100 % | 100 % | 100 % |
| `src/carpetas.js` | 91,66 % | 89,33 % | 100 % | 77,27 % |
| `src/db.js` | 100 % | 96,29 % | 100 % | 57,14 % |
| `src/docs/openapi.js` | 100 % | 100 % | 100 % | 100 % |
| `src/ia.js` | 87,75 % | 87,39 % | 100 % | 80,5 % |
| `src/informe.js` | 100 % | 97,02 % | 100 % | 84,21 % |
| `src/limites.js` | 100 % | 73,33 % | 75 % | 66,66 % |
| `src/routes/auth.js` | 100 % | 97,22 % | 100 % | 88 % |
| `src/routes/candidatos.js` | 100 % | 98,14 % | 100 % | 89,47 % |
| `src/routes/dashboard.js` | 100 % | 100 % | 100 % | 100 % |
| `src/routes/documentos.js` | 100 % | 100 % | 100 % | 100 % |
| `src/routes/extra.js` | 98,86 % | 99,17 % | 100 % | 85,88 % |
| `src/routes/ia.js` | 88,63 % | 87,5 % | 85,71 % | 76,66 % |
| `src/routes/ofertas.js` | 96,39 % | 96,55 % | 100 % | 96,59 % |
| `src/routes/postulaciones.js` | 95,12 % | 94 % | 100 % | 91,07 % |
| `src/routes/solicitud.js` | 91,22 % | 85,29 % | 85,71 % | 75,75 % |
| `src/routes/solicitudes.js` | 96,64 % | 95,06 % | 94,73 % | 90,82 % |
| `src/security.js` | 100 % | 100 % | 100 % | 94,44 % |
| `src/services/email.js` | 100 % | 100 % | 100 % | 90 % |
| `src/subidas.js` | 87,5 % | 89,47 % | 100 % | 60 % |

## 7. Detalle del frontend

### Pruebas por archivo

| Archivo de prueba | Pruebas | Qué verifica |
|---|---:|---|
| `src/App.test.jsx` | 14 | App completa: login con JWT, rutas protegidas, menú y rutas por rol, sesión cerrada ante 401 o al vencer el JWT, búsqueda global (Ctrl+K), perfil, contraseña, tema y logout |
| `src/pages/CandidatoForm/CandidatoFormPage.test.jsx` | 6 | Crear y editar candidatos, validaciones y errores del backend |
| `src/pages/Candidatos/CandidatosPage.test.jsx` | 7 | Listado, búsqueda, filtro por familia y eliminación de candidatos |
| `src/pages/Dashboard/AgendarCita.test.jsx` | 2 | Agendar y eliminar citas; exportar a Google Calendar y `.ics` |
| `src/pages/Dashboard/DashboardPage.test.jsx` | 6 | Inicio: citas del día y avisos |
| `src/pages/Dashboard/VistasAgenda.test.jsx` | 2 | Vistas Semana y Mes de la agenda |
| `src/pages/Extra/Extra.test.jsx` | 12 | Kanban (cambio de estados con selector y arrastre), herramientas y exportaciones, búsqueda, historial y estadísticas |
| `src/pages/Extra/UsuariosPage.test.jsx` | 6 | Administración de usuarios |
| `src/pages/Login/LoginPage.test.jsx` | 6 | Pantalla de acceso |
| `src/pages/Login/RegisterPage.test.jsx` | 5 | Registro de cuenta y verificación por código |
| `src/pages/Ofertas/OfertaFormPage.test.jsx` | 5 | Formulario de oferta: validaciones, creación y edición |
| `src/pages/Ofertas/OfertasPage.test.jsx` | 6 | Administración de ofertas: publicar, despublicar, eliminar, filtros y permisos por rol |
| `src/pages/Ofertas/Postulaciones.test.jsx` | 6 | Postulaciones: filtros, descarga autenticada del CV, estados y derivar a evaluación |
| `src/pages/Portal/OfertaPublicaPage.test.jsx` | 2 | Detalle público de una oferta y botón para postular |
| `src/pages/Portal/PortalPage.test.jsx` | 4 | Portal público: ofertas publicadas, búsqueda y filtros por categoría |
| `src/pages/Portal/PortalPageError.test.jsx` | 1 | Portal público ante un error de carga |
| `src/pages/Portal/PostularPage.test.jsx` | 7 | Formulario de postulación validado y adjunto del CV |
| `src/pages/SolicitudDetalle/AsistenteIA.test.jsx` | 5 | Panel del asistente de IA y revisión humana |
| `src/pages/SolicitudDetalle/SolicitudDetallePage.test.jsx` | 8 | Detalle de la solicitud, evaluación y cambio de estado |
| `src/pages/Solicitudes/SolicitudesPage.test.jsx` | 5 | Listado de solicitudes, pestañas por estado y búsqueda |
| `src/pages/SolicitudForm/SolicitudFormPage.test.jsx` | 6 | Crear solicitud, subir CV y descriptor, errores |
| `src/session.test.ts` | 4 | Sesión: lectura del vencimiento (`exp`) del JWT |
| `src/sumar.test.js` | 1 | Prueba de ejemplo inicial del proyecto |
| `src/utils/calendarioExterno.test.ts` | 6 | Enlace de Google Calendar y archivo `.ics` |
| `src/utils/fechas.test.ts` | 6 | Fechas en hora local |
| `src/utils/informeSolicitud.test.ts` | 4 | Informe imprimible de la solicitud |
| `src/utils/validarLogin.test.ts` | 5 | Validación del formulario de acceso |
| **Total** | **147** | |

### Cobertura por archivo

| Archivo | Líneas | Sentencias | Funciones | Ramas |
|---|---:|---:|---:|---:|
| `src/api.ts` | 82,35 % | 79,01 % | 66,66 % | 76,92 % |
| `src/apiIA.ts` | 40 % | 40 % | 25 % | 100 % |
| `src/apiOfertas.ts` | 73,07 % | 70 % | 68,75 % | 66,66 % |
| `src/App.tsx` | 83,33 % | 75 % | 75 % | 37,5 % |
| `src/AuthContext.tsx` | 100 % | 86,79 % | 88,23 % | 64,7 % |
| `src/catalogoCargosReferencia.ts` | 100 % | 100 % | 100 % | 100 % |
| `src/catalogs.ts` | 100 % | 100 % | 100 % | 100 % |
| `src/components/agenda/AvisoCitaGuardada.tsx` | 100 % | 100 % | 100 % | 100 % |
| `src/components/agenda/CalendarioMes.tsx` | 94,73 % | 92,3 % | 71,42 % | 100 % |
| `src/components/agenda/FormAgendarCita.tsx` | 90,9 % | 91,3 % | 87,5 % | 70 % |
| `src/components/agenda/ListaCitas.tsx` | 100 % | 100 % | 100 % | 81,25 % |
| `src/components/agenda/useAgenda.ts` | 96,15 % | 90,32 % | 100 % | 50 % |
| `src/components/Layout.tsx` | 96,77 % | 91,97 % | 93,33 % | 83,83 % |
| `src/components/Notificaciones.tsx` | 100 % | 41,37 % | 30,76 % | 12,5 % |
| `src/pages/CandidatoForm/CandidatoFormPage.tsx` | 100 % | 97,1 % | 100 % | 80,48 % |
| `src/pages/Candidatos/CandidatosPage.tsx` | 100 % | 100 % | 100 % | 83,87 % |
| `src/pages/Dashboard/DashboardPage.tsx` | 92,72 % | 94,73 % | 89,47 % | 89,65 % |
| `src/pages/Extra/BusquedaPage.tsx` | 100 % | 100 % | 100 % | 80 % |
| `src/pages/Extra/EstadisticasPage.tsx` | 100 % | 100 % | 100 % | 83,33 % |
| `src/pages/Extra/HerramientasPage.tsx` | 100 % | 96,15 % | 94,73 % | 93,75 % |
| `src/pages/Extra/HistorialCandidatoPage.tsx` | 100 % | 100 % | 100 % | 72,22 % |
| `src/pages/Extra/KanbanPage.tsx` | 100 % | 93,22 % | 95,83 % | 81,39 % |
| `src/pages/Extra/UsuariosPage.tsx` | 96,22 % | 93,93 % | 96,15 % | 89,28 % |
| `src/pages/Login/LoginPage.tsx` | 95 % | 89,58 % | 66,66 % | 80 % |
| `src/pages/Login/RegisterPage.tsx` | 96,55 % | 96,61 % | 100 % | 81,48 % |
| `src/pages/Ofertas/OfertaFormPage.tsx` | 93,87 % | 86,36 % | 90,47 % | 79,16 % |
| `src/pages/Ofertas/OfertasPage.tsx` | 97,05 % | 97,67 % | 100 % | 88,37 % |
| `src/pages/Ofertas/PostulacionDetallePage.tsx` | 100 % | 96,15 % | 100 % | 87,8 % |
| `src/pages/Ofertas/PostulacionesPage.tsx` | 100 % | 100 % | 100 % | 82,75 % |
| `src/pages/Portal/OfertaPublicaPage.tsx` | 100 % | 100 % | 100 % | 83,33 % |
| `src/pages/Portal/PortalLayout.tsx` | 100 % | 85,71 % | 100 % | 50 % |
| `src/pages/Portal/PortalPage.tsx` | 100 % | 100 % | 100 % | 85,18 % |
| `src/pages/Portal/PostularPage.tsx` | 96,29 % | 94,11 % | 81,25 % | 87,5 % |
| `src/pages/SolicitudDetalle/AsistenteIA.tsx` | 97,77 % | 94,33 % | 100 % | 75,86 % |
| `src/pages/SolicitudDetalle/SolicitudDetallePage.tsx` | 66,08 % | 58,59 % | 44,92 % | 53,91 % |
| `src/pages/Solicitudes/SolicitudesPage.tsx` | 100 % | 89,74 % | 86,95 % | 87,17 % |
| `src/pages/SolicitudForm/SolicitudFormPage.tsx` | 95,74 % | 96,15 % | 92,59 % | 72,72 % |
| `src/session.ts` | 97,14 % | 95,65 % | 100 % | 95,65 % |
| `src/types.ts` | 0 % | 0 % | 0 % | 0 % |
| `src/utils/calendarioExterno.ts` | 100 % | 97,77 % | 91,66 % | 85,71 % |
| `src/utils/fechas.ts` | 100 % | 97,29 % | 100 % | 78,94 % |
| `src/utils/informeSolicitud.ts` | 100 % | 93,33 % | 100 % | 90,32 % |
| `src/utils/validarLogin.ts` | 100 % | 100 % | 100 % | 100 % |

## 8. Limitaciones y mejoras pendientes

Se informan para que la evidencia sea fiel a lo que realmente cubren las pruebas:

- **`SolicitudDetallePage.tsx` (66 % de líneas)** es la pantalla con menor cobertura del frontend. Las
  pruebas actuales cubren la carga del detalle, el cambio de estado (incluido el rechazo al cerrar sin evaluación
  final), la asignación de responsable y el guardado de la evaluación; no cubren adjuntar ni descargar
  documentos ni abrir el informe imprimible.
- **Ramas del frontend (79,5 %)**: la pauta exige cobertura de líneas, que sí supera el 85 %; la cobertura de
  ramas (caminos alternativos de cada condición) queda por debajo de ese valor y no es el criterio exigido.
- **`apiIA.ts` (40 %), `apiOfertas.ts` (73 %) y `api.ts` (82 %)** tienen funciones de acceso a la API sin prueba
  directa: el panel del asistente de IA se prueba con `apiIA` simulado, por lo que sus llamadas HTTP no se ejecutan.
- **El formulario independiente `solicitud/`** no tiene pruebas automáticas; su endpoint
  (`POST /api/solicitud`) sí está cubierto en el backend.
- **No hay pruebas de extremo a extremo con navegador** (Playwright o Cypress): la pauta las admite como complemento,
  no como requisito. El flujo integrado se prueba con la aplicación completa en jsdom y con supertest.
- **IA y correo**: las pruebas automáticas usan clientes de IA y un servidor SMTP simulados. La llamada real a
  Gemini o Anthropic requiere una clave y no forma parte de las pruebas automáticas; debe comprobarse
  manualmente con CV ficticios.
- `frontend/src/sumar.test.js` es la prueba de ejemplo inicial del proyecto y se conserva.

## 9. Conclusión

Los dos proyectos cuentan con pruebas automatizadas reproducibles con un solo comando, aisladas de los datos
reales, que superan el **85 % de cobertura de líneas** exigido: **96,19 % en el backend** y
**92,8 % en el frontend**. Cubren todos los escenarios mínimos de la pauta (autorización, ofertas,
postulación con CV, validaciones, cambio de estados y flujo integrado).
