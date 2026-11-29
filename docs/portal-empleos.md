# Portal de empleos, ofertas y postulaciones

Cubre el punto de la EP3 "Gestión de ofertas, portal público y carpetas de CV".

## Flujo

```
Panel (Analista/Jefatura/Admin)          Portal público (sin sesión)              Panel
──────────────────────────────          ───────────────────────────              ─────
Crea la oferta → la publica   ──►   /empleos: busca y filtra por categoría
                                     /empleos/:id: detalle + botón «Postular»
                                     /empleos/:id/postular: datos + CV  ──►  /postulaciones: revisa, descarga CV
                                                                              «Derivar a evaluación» ──► solicitud
                                                                              con carpeta, CV y plantillas
```

## Datos

| Tabla | Contenido |
|---|---|
| `ofertas` | cargo, familia (categoría), ubicación, modalidad (Presencial/Híbrida/Remota), fecha de publicación, cupos, descripción, funciones, requisitos, beneficios, sueldo, `publicada` |
| `postulaciones` | oferta, candidato, nombre, correo, teléfono, ciudad, mensaje, estado (Recibida, En revisión, Derivada a evaluación, Descartada), solicitud creada, carpeta |
| `documentos_postulacion` | el CV de cada postulación |

- Una postulación por correo y oferta (índice único).
- El postulante queda como **candidato** (se reutiliza si ya existe con el mismo correo).
- Una base nueva trae 4 ofertas **ficticias** de ejemplo (3 publicadas).

## Carpeta privada del CV

`backend/data/postulaciones/<id>_<Nombre>/CV_<Nombre>.pdf` — identificada con el nombre del postulante y el número de postulación, vinculada a la postulación y a la oferta. Solo PDF/DOC/DOCX de hasta 10 MB. La descarga (`GET /api/postulaciones/:id/cv`) exige sesión con rol Administrador, Analista o Jefatura, y queda en la auditoría. El evaluador ve el CV a través de la solicitud una vez derivada.

## Endpoints

| Método y ruta | Acceso | Uso |
|---|---|---|
| `GET /api/publico/ofertas?q=&familia=&modalidad=` | público | ofertas publicadas, con búsqueda y filtros |
| `GET /api/publico/ofertas/:id` | público | detalle de una oferta publicada |
| `POST /api/publico/ofertas/:id/postulaciones` | público (máx. 10 cada 10 min por IP) | postular: multipart con `nombre`, `correo`, `telefono`, `ciudad`, `mensaje`, `aceptaPrivacidad=true` y `cv` |
| `GET /api/ofertas` · `GET /api/ofertas/:id` | con sesión | listado y detalle (incluye borradores y n.º de postulaciones) |
| `POST /api/ofertas` · `PUT /api/ofertas/:id` | Admin, Analista, Jefatura | crear (opcional `publicada: true`) y editar |
| `PATCH /api/ofertas/:id/publicacion` | Admin, Analista, Jefatura | `{ "publicada": true/false }` |
| `DELETE /api/ofertas/:id` | Admin, Jefatura | solo si no tiene postulaciones (si no, 409: despublicar) |
| `GET /api/postulaciones?oferta_id=&estado=&q=` · `GET /api/postulaciones/:id` | Admin, Analista, Jefatura | listado y detalle |
| `PATCH /api/postulaciones/:id/estado` | Admin, Analista, Jefatura | Recibida / En revisión / Descartada |
| `POST /api/postulaciones/:id/derivar` | Admin, Analista, Jefatura | crea la solicitud de evaluación (`{ "responsableId": n }` opcional) |

Códigos de error: 400 validación, 401 sin sesión, 403 rol sin permiso, 404 no existe o no publicada, 409 duplicada/ya derivada/con postulaciones, 429 demasiados envíos.

## Pruebas

- Frontend (RTL + user-event): `PortalPage.test.jsx` (listado, búsqueda, filtros, sin resultados), `PortalPageError.test.jsx` (servidor caído), `PostularPage.test.jsx` (validaciones, adjunto de CV, envío, error del servidor), `OfertaFormPage.test.jsx` (validación, crear y publicar, editar).
