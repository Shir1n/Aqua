# Asistente de IA (apoyo a la evaluación psicolaboral)

Cubre el punto de la EP3 "Integración de inteligencia artificial": un modelo de IA funcional que apoya la gestión laboral, explicable y sometido a revisión humana.

## Qué hace

En el detalle de cada solicitud, el panel **Asistente de IA** analiza el CV y los antecedentes y propone:

| Resultado | Para qué sirve |
|---|---|
| **Resumen de antecedentes** | Punto de partida para la sección "Antecedentes del candidato" del informe |
| **Fortalezas observadas** y **aspectos a indagar** | Preparar la entrevista |
| **Preguntas sugeridas** (método STAR) | Una o dos por cada competencia de la familia de cargo (las mismas de la plantilla de informe) |
| **Adecuación orientativa** (0–100, Baja/Media/Alta) | Con la **tabla de criterios**: cada criterio, si se cumple (Cumple / Parcial / No evidenciado) y la evidencia del CV |
| **Limitaciones** | Qué faltó o qué no se pudo leer |

## Límites y revisión humana

- La IA **no decide** contratar ni descartar: el texto del sistema se lo prohíbe y la interfaz lo advierte.
- Se le indica **no usar características protegidas** (edad, género, origen, salud, religión, etc.).
- Cada análisis queda **"Pendiente de revisión humana"**. Las sugerencias solo se pueden copiar al formulario de evaluación después de que una persona lo marca como revisado; quién lo revisó, cuándo y su nota quedan en el análisis, en el historial de la solicitud y en la auditoría.
- La puntuación mide cuánto respaldan los antecedentes los requisitos del cargo, no el valor de la persona.

## Privacidad: qué se envía al modelo

1. El CV (PDF o DOCX) se lee **en el servidor** (`unpdf`, `mammoth`). El archivo **nunca** se envía.
2. El texto se **anonimiza** antes de enviarlo: nombre (incluido el encabezado con segundos nombres o apellidos), RUT, dirección, correo, teléfono y enlaces se reemplazan por marcadores como `[CANDIDATO]` o `[RUT]` (`anonimizar()` en `backend/src/ia.js`).
3. Se envían solo: cargo, familia, competencias, antecedentes de la solicitud (anonimizados) y el CV anonimizado. Cada análisis guarda un resumen de **qué se envió**.
4. Igual que pide la pauta, en demostraciones se usan **solo CV ficticios**.

## Técnica

Dos proveedores intercambiables, elegidos con `IA_PROVEEDOR` en `backend/.env`:

| | **Gemini** (Google) — por defecto | **Anthropic** (Claude) |
|---|---|---|
| SDK | `@google/genai`, Interactions API (`ai.interactions.create`) | `@anthropic-ai/sdk`, `beta.messages.parse` |
| Modelo por defecto | `gemini-3.5-flash-lite` | `claude-opus-5-5` |
| Costo | Capa gratuita con límites por minuto y por día | De pago por token |
| Formato | JSON Schema en `response_format` y validación con Zod al recibir | Salida estructurada validada por el SDK |
| Otros | `store: false` (no guarda la conversación); `thinking_level: "medium"` | `effort: "medium"` y fallback del lado del servidor |

- En ambos casos la respuesta se valida con el mismo esquema Zod (`EsquemaAnalisis`): si no cumple el formato, se muestra un error en vez de datos a medias.
- La configuración se lee en cada llamada (no al importar), porque `index.js` carga `.env` después de evaluar los imports.
- Errores traducidos a mensajes claros: sin clave o clave inválida (503), límite de uso (429), modelo inexistente o petición rechazada (502), sin conexión (503), respuesta incompleta o rechazada (502/422).
- **Capa gratuita de Gemini:** según sus términos, Google usa lo enviado para mejorar sus productos y personas pueden revisarlo, y pide no enviar información personal. Por eso el texto se anonimiza y en la demo se usan solo CV ficticios.

## Configuración

En `backend/.env` (ver `backend/.env.example`; el archivo está en `.gitignore`):

```
IA_PROVEEDOR=gemini
GEMINI_API_KEY=...          # https://aistudio.google.com/apikey
# IA_MODELO=gemini-3.5-flash-lite   (opcional)

# o bien:
# IA_PROVEEDOR=anthropic
# ANTHROPIC_API_KEY=sk-ant-...
```

Después de editar `.env`, reinicia el backend.

Sin la clave, el panel muestra "La IA no está configurada" y el resto del sistema funciona igual.

## Endpoints

| Método y ruta | Uso |
|---|---|
| `GET /api/ia/estado` | Si la IA está configurada y qué modelo usa |
| `GET /api/ia/solicitudes/:id` | Último análisis de la solicitud |
| `POST /api/ia/solicitudes/:id/analizar` | Genera un análisis nuevo |
| `POST /api/ia/analisis/:id/revisar` | Registra la revisión humana (`{ "nota": "..." }` opcional) |

Todas exigen sesión. Administrador, Analista y Jefatura pueden usarlo en cualquier solicitud; el Evaluador, solo en las que tiene asignadas (403 en otras).

## Pruebas

- Backend (`npm test` en `backend/`, Vitest): `test/ia.test.js` — anonimización (incluye encabezado y dirección), prompt, parámetros enviados, acotado del puntaje, CV extensos, respuestas rechazadas o incompletas y falta de clave. Usa un **cliente falso**: no llama a la API ni consume créditos.
- Backend, rutas HTTP (`test/ia-rutas.test.js`, supertest + JWT): estado, análisis guardado como pendiente, errores del proveedor, permisos del evaluador, 404 y revisión humana única con historial. Solo se simula la llamada al modelo.
- Swagger: las 4 rutas están documentadas en la sección **Asistente de IA** de `/api/docs`; el esquema del resultado se genera desde el mismo esquema Zod que valida la respuesta.
- Frontend (RTL + user-event): `AsistenteIA.test.jsx` — aviso de apoyo y privacidad, IA no configurada, análisis completo, **bloqueo de uso hasta la revisión humana** y error del servidor.
