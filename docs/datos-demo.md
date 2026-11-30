# Datos de demostración

Para presentar el sistema con datos **100 % ficticios** e iguales en cualquier computador.

## Cómo cargarlos

```bash
# 1. Detén el backend
# 2. Desde la carpeta backend/
npm run demo -- --confirmar
# 3. Inicia el backend y el frontend como siempre
```

- **No borra nada:** la carpeta `backend/data` actual se mueve a `backend/data-respaldo-<fecha>/` (ignorada por git). Para volver a tus datos, renombra esa carpeta a `data`.
- Si el backend está encendido, el script se detiene sin tocar nada.
- Usa los **flujos reales de la API** (portal, derivación, evaluación, agenda), por lo que crea las carpetas, CV, informes Excel, historial y notificaciones igual que el uso normal.
- **No envía correos** (desactiva SMTP durante la carga) y **no llama a la IA** (sin costo).

## Cuentas de prueba

Contraseña de todas: `Demo-AquaChile-2026`

| Rol | Correo |
|---|---|
| Administrador | admin@aqua.test |
| Analista | camila@aqua.test |
| Evaluadora | maria.victoria@aqua.test |
| Jefatura | jefatura@aqua.test |

## Qué trae

| Elemento | Detalle |
|---|---|
| Ofertas | 6: 5 publicadas en `/empleos` (presencial, híbrida y remota) y "Jefe/a de Turno" como borrador |
| Postulaciones | 6 con CV ficticio en PDF: Valentina, Tomás y Josefa **derivadas**; Matías **en revisión**; Daniela **recibida** (lista para derivar en vivo); Ignacio **descartado** |
| Solicitudes | Valentina **finalizada** (evaluación completa e informe Excel lleno); Tomás **en proceso** (borrador y 2 citas en la agenda); Josefa y Rodrigo **sin responsable**; Rodrigo entró por el formulario de solicitud de reclutadores; más 5 solicitudes del seed |

Todos los nombres, RUT, direcciones, correos (`@correo-prueba.cl`) y empresas son inventados. Los CV se generan con `backend/scripts/cv-ficticio.js`.

## Guion sugerido para la demo

1. **Portal público** (`/empleos`, sin sesión): filtrar por categoría y modalidad, abrir una oferta y postular con un CV ficticio.
2. **Analista** (`camila@aqua.test`): ver la nueva postulación, descargar el CV y **derivar a evaluación** a Daniela.
3. **Evaluadora** (`maria.victoria@aqua.test`): Inicio con su agenda; abrir la solicitud de Tomás y completar la evaluación.
4. **Asistente de IA**: en la solicitud de Josefa o Rodrigo, "Analizar CV y antecedentes", mostrar criterios y **marcar como revisado** (requiere la clave en `backend/.env`).
5. **Resultado**: solicitud de Valentina con su informe Excel completo y el historial.
6. **Administrador**: usuarios, auditoría y Swagger en `/api/docs`.
