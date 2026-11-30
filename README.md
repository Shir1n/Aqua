# SIGMA-Aqua — reclutamiento y evaluación psicolaboral para AquaChile

MVP full stack que centraliza **candidatos, ofertas laborales, postulaciones, solicitudes y evaluaciones psicolaborales**
del área de Reclutamiento y Selección: React + Vite en el frontend, Node.js + Express en el backend y SQLite como base de datos.

## Qué incluye

- **Panel interno** (con sesión): Inicio con la agenda de citas, Candidatos, Solicitudes, Tablero Kanban, Ofertas, Postulaciones,
  Herramientas, Estadísticas y administración de Usuarios. Las funciones se muestran según el rol
  (Administrador, Analista, Evaluador y Jefatura) y la API las valida por separado.
- **Portal público de empleos** (sin sesión, en `/empleos`): ofertas publicadas con búsqueda y filtros, detalle y formulario de
  postulación con CV. Cada postulación crea una carpeta privada con el CV, que se consulta y descarga desde el panel.
- **Flujo de evaluación**: una postulación o una solicitud se asigna a un evaluador, que registra la evaluación y completa el
  informe Excel de la carpeta. Estados: Pendiente, En proceso y Finalizada.
- **Formulario público de solicitud** (`solicitud/`): aplicación independiente que envía la solicitud al backend y avisa por correo.
- **Asistente de IA** en el detalle de cada solicitud: resumen, preguntas de entrevista y adecuación orientativa a partir del CV
  anonimizado, siempre con revisión humana. Ver [`docs/asistente-ia.md`](docs/asistente-ia.md).
- **Agenda** en el Inicio, con exportación de cada cita a Google Calendar o a un archivo `.ics`.
- **Seguridad**: autenticación con **JWT** (HS256, 12 h) cuyo cierre de sesión invalida el token, permisos por rol en la API,
  contraseñas con scrypt y errores 500 sin detalles internos.
- **API REST documentada con Swagger/OpenAPI** en `/api/docs`.

## Inicio rápido en Windows PowerShell

1. Instala **Node.js 24** o superior (el backend usa `node:sqlite`) y comprueba `node -v` y `npm -v`.
2. Abre PowerShell **en esta carpeta**.
3. Instala las dependencias: `npm ci --prefix frontend`, `npm ci --prefix backend` y `npm ci --prefix solicitud`.
4. Crea `backend/.env` copiando `backend/.env.example` y completa lo que necesites:
   - `JWT_SECRET`: obligatoria en producción (mínimo 32 caracteres; el ejemplo explica cómo generarla). En desarrollo, si falta,
     se usa una clave temporal y las sesiones se pierden al reiniciar.
   - `SMTP_*`: correo para los códigos de verificación y los avisos de solicitudes nuevas.
   - `IA_PROVEEDOR` y la clave del proveedor (`GEMINI_API_KEY` o `ANTHROPIC_API_KEY`): solo para el asistente de IA; sin clave,
     el resto de la aplicación funciona igual. Usa solo CV ficticios.
5. Ejecuta `powershell -ExecutionPolicy Bypass -File .\iniciar.ps1`.
6. Abre la dirección local que imprima Vite (habitualmente `http://localhost:5173`; puede variar).

También puedes usar `make dev` si tienes `make` disponible; el Makefile instala dependencias en cada ejecución.

**Datos de demostración:** para presentar el sistema con datos 100 % ficticios e iguales en cualquier computador, detén el backend y ejecuta `npm run demo -- --confirmar` desde `backend/`. No borra nada: tus datos actuales se mueven a `backend/data-respaldo-<fecha>/`. Ver [`docs/datos-demo.md`](docs/datos-demo.md), con las cuentas de prueba y un guion sugerido.

| Qué | Dirección habitual |
|---|---|
| Panel interno | `http://localhost:5173` |
| Portal público de empleos | `http://localhost:5173/empleos` |
| API | `http://localhost:3001` |
| Documentación Swagger | `http://localhost:3001/api/docs` |

## Estructura

- `frontend/`: panel interno, portal público de empleos, login y registro.
- `backend/`: API Express, autenticación JWT, SQLite, SMTP, informes Excel, asistente de IA y Swagger; sus pruebas están en `backend/test/`.
- `solicitud/`: formulario independiente de solicitud.
- `plantillas/`: plantillas de informe (Excel) y pauta de entrevista (Word) por familia de cargo.
- `docs/`: documentación técnica, manuales de pruebas y evidencias de cobertura.
- `ScreenShots/`: capturas de referencia.
- `SOLUCION_DE_PROBLEMAS.md`: guía de incidentes y soluciones.

## Pruebas y cobertura

El proyecto tiene pruebas automáticas independientes para el backend y el frontend, con cobertura de líneas **superior al 85 %
en cada uno**, medida por separado:

| Proyecto | Pruebas | Cobertura de líneas |
|---|---:|---:|
| Backend (Vitest + supertest) | 179 | **96,2 %** |
| Frontend (Vitest + React Testing Library + user-event) | 147 | **92,8 %** |

Para reproducirlo (no requiere `.env`, servidores ni claves):

```bash
cd backend  && npm test && npm run test:coverage    # pruebas y reporte en backend/coverage/index.html
cd frontend && npm run test:run && npm run test:coverage    # pruebas y reporte en frontend/coverage/index.html
```

Los comandos `test:coverage` fallan si la cobertura de líneas baja del 85 %. Las pruebas usan una carpeta de datos temporal y
datos ficticios: nunca modifican `backend/data`.

- **Informe de pruebas completo** (resultados, cobertura por archivo, qué verifica cada prueba y limitaciones):
  [`docs/informe-de-pruebas.md`](docs/informe-de-pruebas.md)
- Evidencia de las ejecuciones: [`docs/evidencias/`](docs/evidencias/)
- Guías: [`docs/pruebas-backend.md`](docs/pruebas-backend.md) y [`docs/pruebas-frontend.md`](docs/pruebas-frontend.md)

## Documentación

| Documento | Contenido |
|---|---|
| [`docs/informe-de-pruebas.md`](docs/informe-de-pruebas.md) | Informe de pruebas y cobertura de frontend y backend |
| [`docs/portal-empleos.md`](docs/portal-empleos.md) | Ofertas, portal público y postulaciones con CV |
| [`docs/asistente-ia.md`](docs/asistente-ia.md) | Asistente de IA: qué hace, límites, privacidad y configuración |
| [`docs/datos-demo.md`](docs/datos-demo.md) | Datos de demostración ficticios (`npm run demo`) y guion de la presentación |
| [`docs/registro-cuentas.md`](docs/registro-cuentas.md) | Registro de cuentas y contraseñas iniciales |
| [`docs/README.md`](docs/README.md) | Índice del resto de la documentación técnica |
| `/api/docs` | Swagger UI de la API (con el servidor en marcha) |

## Datos y credenciales

**Datos:** se incluye `backend/data/aqua.db` procedente del ZIP del usuario para conservar registros y cuentas de prueba. Es información sensible: no la publiques ni la envíes a terceros. Si ya tienes datos más nuevos en tu equipo, **no sobrescribas tu archivo `backend/data/aqua.db`**.

**Inicio de sesión:** en una instalación nueva el backend asigna contraseñas iniciales a las cuentas de ejemplo y las imprime en su consola (copia en `backend/data/credenciales-iniciales.txt`). Entra como `admin@aqua.test` y, en *Administración de usuarios*, crea cuentas con contraseña o restablece las existentes. Ver `docs/registro-cuentas.md`.

**Credenciales:** `backend/.env` está excluido deliberadamente de git. Conserva tu copia local segura, nunca subas claves (SMTP, JWT o de IA) y rota cualquier contraseña que se haya expuesto.
