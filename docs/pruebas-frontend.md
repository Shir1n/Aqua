# Pruebas del frontend

Pruebas unitarias y funcionales de interfaz (React) con **Vitest**, **React Testing Library** y
**user-event**, y cobertura **v8**.

> Resultados completos de backend y frontend, cobertura por archivo y limitaciones: [Informe de pruebas](informe-de-pruebas.md).

## Cómo ejecutarlas

```bash
cd frontend
npm install
npm run test:run       # corre todas las pruebas una vez
npm run test:coverage  # pruebas + reporte de cobertura (falla si las líneas bajan de 85 %)
```

El reporte HTML queda en `frontend/coverage/index.html` (ignorado por git).

## Cómo están hechas

- **Interacción real con user-event**: las pruebas escriben, seleccionan opciones, hacen clic,
  usan el teclado (Ctrl+K, Escape, Enter) y suben archivos como lo haría una persona.
- **Router y sesión reales**: se renderiza con `MemoryRouter` y `AuthProvider`; `App.test.jsx`
  monta la aplicación completa (rutas protegidas, menú por rol, login y cierre de sesión).
- **API simulada a nivel HTTP** (`src/test/api-falsa.tsx`): se reemplaza `fetch` por un servidor
  falso que responde por método y ruta. Así las páginas usan el `api.ts` real y se verifica qué
  envían (cuerpo, `Authorization: Bearer <JWT>`, `FormData` con el CV) y cómo reaccionan a 400,
  401, 403, 404, 409 y 500.
- Solo datos y archivos ficticios.

## Qué se prueba (puntos de la pauta)

| Punto | Pruebas |
|---|---|
| Login / autorización | `App.test.jsx`: login con JWT, error de credenciales, redirección sin sesión, menú y rutas por rol (Evaluador no entra a Usuarios ni Ofertas), cierre de sesión ante 401 y al vencer el JWT, logout. `session.test.ts`: lectura de `exp`. `RegisterPage.test.jsx`: registro y verificación por código. |
| Publicación y filtrado de ofertas | `OfertasPage.test.jsx` (publicar, despublicar, eliminar, filtros, permisos por rol), `OfertaFormPage.test.jsx`, `PortalPage.test.jsx` (búsqueda y filtros por categoría), `OfertaPublicaPage.test.jsx` |
| Postulación y adjunto de CV | `PostularPage.test.jsx` (formulario validado y CV), `Postulaciones.test.jsx` (consulta, descarga autenticada del CV, derivar a evaluación) |
| Validaciones | Formularios de candidato, solicitud, oferta, registro, usuarios y contraseña; errores del backend mostrados al usuario |
| Cambio de estados | `Extra.test.jsx` (Kanban: selector y arrastrar y soltar, con reversión si el backend rechaza), `SolicitudDetallePage.test.jsx`, `Postulaciones.test.jsx` (revisión, descarte, reapertura) |
| Flujo integrado | `App.test.jsx` (login → Inicio → navegación → búsqueda global → perfil → logout), `SolicitudFormPage.test.jsx` (crear solicitud y subir CV), agenda con Google Calendar y `.ics` |

## Resultado

147 pruebas en 27 archivos, todas aprobadas.

| Métrica | Cobertura |
|---|---|
| Líneas | **92,8 %** |
| Sentencias | 89,05 % |
| Funciones | 85,2 % |
| Ramas | 79,49 % |

Se excluye `src/main.tsx`, que solo monta `<App/>` en el DOM.

## Cambios de accesibilidad hechos al escribir las pruebas

Los formularios de candidato y de solicitud tenían etiquetas sin asociar a su campo (un lector de
pantalla no sabía qué campo era cuál). Se agregaron `id`/`htmlFor`, y las pruebas ahora buscan los
campos por su etiqueta visible.
