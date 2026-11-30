# Manual de usuario — SIGMA-Aqua

**Sistema de Gestión de Evaluaciones Psicolaborales · AquaChile, Reclutamiento y Selección**
Versión 1.0 · noviembre de 2026

> Las capturas de este manual usan **datos ficticios** de demostración (`npm run demo`). Ningún nombre, RUT, correo ni CV corresponde a personas reales.

---

## Índice

1. [¿Qué es SIGMA-Aqua?](#1-qué-es-sigma-aqua)
2. [Perfiles de usuario](#2-perfiles-de-usuario)
3. [Acceso al sistema](#3-acceso-al-sistema)
4. [Portal público de empleos (postulantes)](#4-portal-público-de-empleos-postulantes)
5. [Inicio del panel](#5-inicio-del-panel)
6. [Ofertas laborales](#6-ofertas-laborales)
7. [Postulaciones](#7-postulaciones)
8. [Formulario de solicitud para reclutadores](#8-formulario-de-solicitud-para-reclutadores)
9. [Solicitudes de evaluación](#9-solicitudes-de-evaluación)
10. [Evaluación psicolaboral](#10-evaluación-psicolaboral)
11. [Asistente de IA](#11-asistente-de-ia)
12. [Seguimiento: tablero, estadísticas y herramientas](#12-seguimiento-tablero-estadísticas-y-herramientas)
13. [Administración (solo Administrador)](#13-administración-solo-administrador)
14. [Preguntas frecuentes y mensajes del sistema](#14-preguntas-frecuentes-y-mensajes-del-sistema)

---

## 1. ¿Qué es SIGMA-Aqua?

SIGMA-Aqua centraliza el proceso de reclutamiento y evaluación psicolaboral de AquaChile:

```
Oferta publicada → Postulación con CV → Revisión → Solicitud de evaluación → Entrevista y evaluación → Informe
```

| Módulo | Para qué sirve |
|---|---|
| **Portal de empleos** | Los postulantes ven las ofertas vigentes y postulan con su CV, sin crear cuenta. |
| **Ofertas y postulaciones** | El equipo de reclutamiento publica ofertas y revisa a los postulantes. |
| **Solicitudes de evaluación** | Cada evaluación psicolaboral, con su carpeta de documentos, responsable y estado. |
| **Evaluación** | El evaluador registra competencias, resultados y conclusiones; el sistema llena el **informe Excel** automáticamente. |
| **Asistente de IA** | Sugerencias de apoyo (resumen, preguntas y adecuación orientativa) que siempre revisa una persona. |
| **Seguimiento** | Agenda de entrevistas, tablero Kanban, estadísticas, notificaciones y auditoría. |

## 2. Perfiles de usuario

| Perfil | Puede |
|---|---|
| **Administrador** | Todo lo anterior, además de administrar usuarios y roles, ver la auditoría y descargar respaldos. |
| **Analista** | Publicar ofertas, revisar postulaciones, crear y derivar solicitudes, asignar evaluadores y adjuntar documentos. |
| **Jefatura** | Lo mismo que el Analista, además de evaluar, agendar y eliminar ofertas sin postulaciones o candidatos. |
| **Evaluador** | Ver y evaluar **solo las solicitudes que tiene asignadas**, agendar sus entrevistas y usar el asistente de IA en ellas. |

Las opciones que un perfil no puede usar no aparecen en su menú, y el servidor también las bloquea.

## 3. Acceso al sistema

| Aplicación | Dirección (instalación local) | Quién la usa |
|---|---|---|
| Panel de gestión | `http://localhost:5173` | Equipo de AquaChile (con usuario y contraseña) |
| Portal de empleos | `http://localhost:5173/empleos` | Postulantes (público) |
| Formulario de solicitud | `http://localhost:5174` | Reclutadores que piden una evaluación |

### Iniciar sesión

![Pantalla de inicio de sesión](manual/06-acceso-login.jpg)

1. Ingresa tu **correo** y **contraseña**.
2. Marca **Recordarme** solo en un computador personal: mantiene la sesión al cerrar el navegador. Sin marcarlo, la sesión termina al cerrar el navegador.
3. Presiona **Ingresar**.

- Por seguridad, la sesión vence a las **12 horas**; después de ese tiempo el sistema pide iniciar sesión de nuevo.
- **¿Olvidaste tu contraseña?** muestra cómo pedirle a un administrador que la restablezca.
- Desde el login también se puede ir al portal con **Ver ofertas laborales**.

### Tu perfil

Desde el menú de tu nombre (arriba a la derecha) puedes usar **Mi perfil** (cambiar tu nombre), **Cambiar contraseña** (mínimo 12 caracteres), **Mi actividad** (tus últimas acciones), **Preferencias**, **Modo oscuro** y **Cerrar sesión**.

## 4. Portal público de empleos (postulantes)

### Ver y buscar ofertas

![Portal de empleos con las ofertas publicadas](manual/01-portal-ofertas.jpg)

El portal muestra solo las ofertas **publicadas**. Cada tarjeta indica categoría, modalidad, ubicación, cupos y fecha de publicación.

Para encontrar una oferta:
- Escribe en el **buscador** un cargo, ciudad o palabra clave.
- Filtra por **categoría** (familia de cargo) y por **modalidad** (presencial, híbrida o remota).

![Ofertas filtradas por modalidad presencial](manual/02-portal-filtros.jpg)

### Detalle de una oferta

![Detalle de una oferta con sueldo, funciones, requisitos y beneficios](manual/03-portal-detalle-oferta.jpg)

Muestra la descripción, **funciones principales**, **requisitos**, **beneficios**, **sueldo**, ubicación, modalidad y cupos. Para postular, presiona **Postular a esta oferta**.

### Postular

![Formulario de postulación con CV adjunto](manual/04-portal-postulacion.jpg)

1. Completa **nombre**, **correo**, **teléfono** y, si quieres, ciudad y un mensaje.
2. Adjunta tu **CV en PDF, DOC o DOCX** (máximo 10 MB).
3. Acepta el uso de tus datos para el proceso de selección.
4. Presiona **Enviar postulación**.

El formulario indica en rojo los datos que faltan o no son válidos. Se acepta **una postulación por correo en cada oferta**.

![Confirmación de postulación enviada](manual/05-portal-confirmacion.jpg)

Al enviarla, el sistema guarda el CV en una **carpeta privada** con el nombre del postulante, que solo el equipo de reclutamiento puede abrir.

## 5. Inicio del panel

![Inicio con la agenda, solicitudes que necesitan atención y resumen](manual/07-inicio-analista.jpg)

La pantalla de inicio reúne lo más importante del día:

- **Mi agenda**: citas del día, de la semana o del mes. Usa **Agendar cita** para programar una entrevista, y **Nueva solicitud** para crear una evaluación.
- **Necesita tu atención**: solicitudes **sin responsable** y solicitudes activas **sin cita agendada**.
- **Resumen de solicitudes**: cuántas están pendientes, en proceso y finalizadas.

El **menú lateral** da acceso a Candidatos, Solicitudes, Ofertas, Postulaciones, Tablero Kanban, Herramientas y Estadísticas. La **campana** muestra tus notificaciones y la **lupa** busca candidatos y solicitudes.

## 6. Ofertas laborales

*Perfiles: Administrador, Analista y Jefatura.*

![Listado de ofertas laborales con su estado y postulaciones](manual/08-ofertas-panel.jpg)

- Filtra con **Todas / Publicadas / No publicadas** o busca por cargo, categoría o ubicación.
- La columna **Postulaciones** muestra cuántas personas postularon; al hacer clic se abren sus postulaciones.
- **Publicar / Despublicar**: muestra u oculta la oferta en el portal al instante.
- **Ver portal** abre el portal público tal como lo ven los postulantes.

### Crear o editar una oferta

![Formulario de nueva oferta](manual/09-ofertas-nueva.jpg)

Completa cargo, **categoría** (familia de cargo), ubicación, **modalidad**, **cupos**, **sueldo o rango salarial**, descripción, funciones, requisitos y beneficios. En funciones, requisitos y beneficios escribe **una idea por línea**: el portal las muestra como lista.

- **Guardar como borrador**: la deja lista pero sin publicar.
- **Guardar y publicar**: la deja visible en el portal de inmediato.

Una oferta **con postulaciones no se puede eliminar**: en ese caso, despublícala.

## 7. Postulaciones

*Perfiles: Administrador, Analista y Jefatura.*

![Listado de postulaciones con su estado](manual/10-postulaciones-lista.jpg)

Filtra por **oferta**, por **estado** o busca por nombre, correo o cargo. Los estados son:

| Estado | Significado |
|---|---|
| **Recibida** | Llegó desde el portal y no se ha revisado. |
| **En revisión** | El equipo la está analizando. |
| **Derivada a evaluación** | Ya tiene una solicitud de evaluación psicolaboral. |
| **Descartada** | No continúa en el proceso (se puede reabrir). |

### Revisar y derivar una postulación

![Detalle de una postulación con el CV y la opción de derivar](manual/11-postulacion-detalle.jpg)

1. Revisa los datos y el mensaje del postulante, y **descarga su CV**.
2. Usa **Marcar en revisión** o **Descartar** según corresponda.
3. Para avanzar, elige un **evaluador responsable** (o "Asignar más tarde") y presiona **Derivar a evaluación**.

Al derivar, el sistema crea la **solicitud de evaluación** con su carpeta: copia del CV, plantilla de **informe Excel** y **pauta de entrevista** de la familia del cargo. El evaluador recibe una notificación.

## 8. Formulario de solicitud para reclutadores

![Formulario de solicitud de evaluación psicolaboral](manual/21-formulario-solicitud.jpg)

Es la otra vía de entrada: el reclutador pide directamente una evaluación (por ejemplo, para un candidato interno), sin pasar por el portal.

1. Completa los datos del **solicitante**, del **candidato** (origen interno o externo) y del **cargo** (familia, ubicación, unidad, CECO, si requiere referencias).
2. Adjunta el **CV** y, si existe, el **descriptor del cargo** (arrastrando el archivo o con clic).
3. Indica los **aspectos a indagar** y envía.

La solicitud aparece en el panel como **Pendiente** y sin responsable, y se avisa al equipo.

## 9. Solicitudes de evaluación

![Listado de solicitudes con estado y responsable](manual/12-solicitudes-lista.jpg)

- La barra superior muestra el total y la proporción de **pendientes, en proceso y finalizadas**.
- Filtra con las pestañas de estado o el buscador; haz clic en una fila para abrir el detalle.
- **Nueva solicitud** permite crearla desde el panel para un candidato ya registrado.

### Detalle de la solicitud

![Detalle de una solicitud con sus datos y la evaluación](manual/13-solicitud-detalle.jpg)

A la izquierda están los **datos de la solicitud** (candidato, cargo, familia, reclutador, origen, ubicación y observaciones).

![Documentos de la carpeta y competencias de la evaluación](manual/14-solicitud-documentos-evaluacion.jpg)

- **Documentos**: CV, formulario recibido, plantilla de informe y pauta de entrevista. Cada uno se **descarga** con su botón. Con **Adjuntar / Reemplazar CV** o **descriptor** se actualizan los archivos.
- **Responsable (evaluador)**: Analista, Jefatura y Administrador pueden asignarlo o cambiarlo.
- **Actualizar estado**: Pendiente, En proceso o Finalizada. Una solicitud **solo se puede finalizar** si tiene una evaluación final con fecha y resultado.
- **Descargar informe PDF**: genera un resumen imprimible de la solicitud y su evaluación.

## 10. Evaluación psicolaboral

*Perfiles: Evaluador (en sus solicitudes asignadas), Jefatura y Administrador.*

El formulario de evaluación sigue el mismo orden que el informe Excel:

| Sección | Contenido |
|---|---|
| **Antecedentes del candidato** | Viene prellenado con los datos de la solicitud; complétalo con la trayectoria. |
| **Motivos de postulación** | Lo que motiva al candidato. |
| **Competencias evaluadas** | Las competencias de la **familia del cargo**, con nivel de 1 a 5 y la **evidencia** observada en la entrevista. |
| **Fortalezas** y **Oportunidades de mejora** | Síntesis del evaluador. |
| **Fecha de evaluación** y **Resultado general** | Recomendado, Recomendado con observaciones o No recomendado. |
| **Conclusiones** y **Recomendaciones** | Cierre del informe. |

- Con **Guardar como borrador** marcado, puedes guardar avances; el informe Excel muestra "(BORRADOR)" en el título.
- Para la **evaluación final**, desmarca borrador e indica **fecha** y **resultado**.
- El sistema no guarda una evaluación **completamente vacía**.
- Cada vez que guardas, los datos se traspasan al **informe Excel** de la carpeta, que se descarga desde **Documentos**.

## 11. Asistente de IA

El asistente apoya al analista y al evaluador **antes de la entrevista**. **No decide contratar ni descartar**: sus resultados son orientativos y una persona debe revisarlos.

![Panel del asistente de IA con el aviso de privacidad](manual/15-ia-panel.jpg)

### Cómo usarlo

1. En el detalle de la solicitud, presiona **Analizar CV y antecedentes** (tarda unos segundos).
2. Revisa el resultado:

![Adecuación orientativa y criterios usados](manual/16-ia-criterios.jpg)

- **Adecuación orientativa** (0 a 100, Baja / Media / Alta) con la **tabla de criterios**: cada requisito, si se cumple (Cumple, Parcial o No evidenciado) y la **evidencia** del CV.
- **Resumen de antecedentes**, **fortalezas observadas** y **aspectos a indagar**.

![Preguntas sugeridas, limitaciones y revisión humana](manual/17-ia-preguntas-revision.jpg)

- **Preguntas sugeridas** para la entrevista (método STAR), por competencia, con qué observar en la respuesta.
- **Limitaciones** del análisis (información que faltó o no se pudo leer).

3. **Revisión humana (obligatoria)**: escribe una nota con lo que validaste o descartas y presiona **Marcar como revisado**. Solo entonces se habilita **Usar en "Antecedentes del candidato"**, y queda registrado quién lo revisó y cuándo.

### Privacidad y límites

- El archivo del CV **nunca sale del servidor**. Al proveedor de IA se envía solo el texto del CV **anonimizado** (sin nombre, RUT, dirección, correo, teléfono ni enlaces), junto con el cargo y sus competencias.
- En la capa gratuita de Google Gemini, Google puede usar lo enviado para mejorar sus productos: por eso **solo deben usarse CV ficticios** mientras no se contrate un plan de pago.
- La puntuación puede variar un poco entre análisis: es una referencia, no una nota del candidato.
- Si la IA no está configurada en el servidor, el panel lo indica y el resto del sistema funciona igual.

## 12. Seguimiento: tablero, estadísticas y herramientas

### Tablero Kanban

![Tablero Kanban con las solicitudes por estado](manual/19-kanban.jpg)

Muestra las solicitudes en columnas **Pendiente, En proceso y Finalizada**. Cambia el estado arrastrando la tarjeta o con **Mover a**; los cambios se guardan solos y respetan las mismas reglas (no se puede finalizar sin evaluación final).

### Estadísticas

![Estadísticas del proceso](manual/18-estadisticas.jpg)

Total de solicitudes, finalizadas, tasa de finalización, distribución por estado, solicitudes por mes y **actividad por evaluador**.

### Otras herramientas

- **Herramientas**: exportación de candidatos y solicitudes a **Excel (CSV)**, recordatorios de los próximos 3 días y solicitudes sin evaluador. El **respaldo** de la base de datos es solo para el Administrador.
- **Notificaciones** (campana): nuevas postulaciones, solicitudes recibidas, asignaciones y cambios de estado.
- **Búsqueda** (lupa): encuentra candidatos y solicitudes por nombre, cargo o número.

## 13. Administración (solo Administrador)

![Administración de usuarios](manual/20-admin-usuarios.jpg)

- **Nuevo usuario**: nombre, correo, rol y contraseña (mínimo 12 caracteres; **Generar** propone una segura). Entrega la contraseña por un canal seguro.
- **Rol**: se cambia desde la lista; al cambiarlo, se cierran las sesiones del usuario.
- **Desactivar / Activar**: bloquea o restablece el acceso sin borrar la cuenta. La cuenta principal de administración está protegida.
- **Restablecer** contraseña: para quien la olvidó; se cierran sus sesiones abiertas.
- **Auditoría administrativa**: registro de las acciones importantes (quién, qué y cuándo).

## 14. Preguntas frecuentes y mensajes del sistema

| Mensaje o situación | Qué hacer |
|---|---|
| "Credenciales incorrectas o cuenta no verificada" | Revisa el correo y la contraseña. Si la olvidaste, pide a un administrador que la restablezca. |
| "La sesión venció; inicia sesión nuevamente" | La sesión dura 12 horas. Vuelve a ingresar. |
| "No tienes permiso para esta acción" | Tu perfil no tiene esa función (ver [Perfiles](#2-perfiles-de-usuario)). |
| "Solo el evaluador asignado…" | La solicitud está asignada a otra persona. Pide la reasignación a un analista. |
| "Finaliza primero la evaluación con resultado y fecha…" | Guarda la evaluación **final** (sin borrador) antes de cerrar la solicitud. |
| "La evaluación está vacía…" | Registra al menos una competencia, la fecha, el resultado u observaciones. |
| "Formato no permitido: solo PDF, DOC o DOCX" / límite de 10 MB | Convierte el archivo o redúcelo antes de subirlo. |
| "Ya existe una postulación con este correo para esta oferta" | Cada persona postula una vez por oferta. |
| "La IA no está configurada…" | El administrador debe configurar la clave del proveedor en el servidor. |
| "Se alcanzó el límite de uso de Gemini…" | Espera unos minutos o al día siguiente; el resto del sistema sigue funcionando. |

---

### Anexo: cuentas de la demostración

Con los datos de demostración (`npm run demo`), todas las cuentas usan la contraseña `Demo-AquaChile-2026`:

| Perfil | Correo |
|---|---|
| Administrador | admin@aqua.test |
| Analista | camila@aqua.test |
| Evaluadora | maria.victoria@aqua.test |
| Jefatura | jefatura@aqua.test |

Son credenciales **ficticias solo para la demostración**. En un uso real, cada persona debe tener su propia cuenta y contraseña.
