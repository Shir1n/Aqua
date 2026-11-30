# Preparar el PC de la presentación

Lista de pasos para dejar SIGMA-Aqua funcionando en otro computador, con datos ficticios, IA y carpetas en Google Drive.
Hazla **el día antes** y repite solo la sección "El día de la presentación".

## 0. Antes (en GitHub)

- Asegúrate de que los PR pendientes estén **mergeados en `main`** (manual de usuario y carpetas en Drive), o usa la rama
  que corresponda al clonar.

## 1. Programas

| Programa | Para qué | Comprobar |
|---|---|---|
| [Node.js 24 o superior](https://nodejs.org/) | Backend y frontend | `node -v` y `npm -v` |
| [Git](https://git-scm.com/) | Descargar el proyecto | `git --version` |
| [Google Drive para escritorio](https://www.google.com/drive/download/) | Subir las carpetas de postulantes | Ícono en la barra de tareas |

## 2. Proyecto

```powershell
git clone https://github.com/Shir1n/Aqua.git
cd Aqua
npm ci --prefix backend
npm ci --prefix frontend
npm ci --prefix solicitud
```

Si ya estaba clonado: `git switch main` y `git pull`.

## 3. Google Drive

1. Abre Google Drive para escritorio e inicia sesión con la **cuenta del proyecto**. Puede pedir un código de
   verificación al teléfono de quien administra la cuenta: tenlo a mano.
2. *Preferencias → Google Drive →* **Duplicar archivos**.
3. Comprueba que exista `Mi unidad\SIGMA-Aqua` en el Explorador de archivos y anota su ruta. Suele ser
   `C:\Users\<usuario-de-windows>\Mi unidad\SIGMA-Aqua`.

## 4. `backend/.env`

Copia `backend/.env.example` como `backend/.env` y completa:

| Variable | Valor |
|---|---|
| `JWT_SECRET` | Genera una: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `IA_PROVEEDOR` | `gemini` |
| `GEMINI_API_KEY` | La clave del proyecto (pégala directo en el archivo, nunca en chats ni en git) |
| `AQUA_CARPETAS_DIR` | La ruta del paso 3, p. ej. `C:\Users\<usuario>\Mi unidad\SIGMA-Aqua` |
| `SMTP_*` | Opcional: correo del proyecto y su contraseña de aplicación |

## 5. Datos de demostración

Con el backend **detenido**, desde `backend/`:

```powershell
npm run demo -- --confirmar
```

Crea la base con datos ficticios en `backend/data` y las carpetas de postulantes en `SIGMA-Aqua`. Si ya había
carpetas allí, las mueve a `SIGMA-Aqua\respaldo-<fecha>\`. Cuentas y guion en [`datos-demo.md`](datos-demo.md)
(contraseña de todas: `Demo-AquaChile-2026`).

## 6. Iniciar

Desde la carpeta del proyecto:

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```

Se abren tres ventanas (backend, panel y formulario de solicitud).

## 7. Comprobación rápida

- [ ] `http://localhost:5173/empleos` muestra 5 ofertas.
- [ ] Entrar como `camila@aqua.test` y abrir la solicitud de Valentina: el CV y el informe Excel se descargan.
- [ ] `SIGMA-Aqua\solicitudes` y `SIGMA-Aqua\postulaciones` tienen carpetas y en drive.google.com aparecen sincronizadas.
- [ ] Asistente de IA en la solicitud de Josefa: "Analizar CV y antecedentes" responde (requiere internet).
- [ ] `http://localhost:3001/api/docs` abre Swagger.

## El día de la presentación

1. Conecta el PC a internet y espera que Drive termine de sincronizar.
2. Si se hicieron pruebas después de preparar, vuelve a cargar la demo (paso 5) para partir limpio.
3. Inicia con `iniciar.ps1` y repasa la comprobación rápida.

## Si algo falla

| Problema | Qué hacer |
|---|---|
| La IA dice "no configurada" | Revisa `GEMINI_API_KEY` en `backend/.env` y reinicia el backend |
| Error 403 de Gemini | La clave no tiene acceso a la capa gratuita: usa otra clave (ver [`asistente-ia.md`](asistente-ia.md)) |
| Sin internet | Todo funciona menos la IA y el correo; Drive sube las carpetas al volver la conexión |
| "No se encuentra el documento" | La ruta de `AQUA_CARPETAS_DIR` no coincide con la carpeta real: corrígela o vuelve a cargar la demo |
| Puerto ocupado | Cierra otras ventanas del backend o del frontend y vuelve a iniciar |
