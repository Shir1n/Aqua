# Carpetas de postulantes en Google Drive

El backend crea una carpeta por solicitud (`solicitudes/0001_Nombre/`: CV, descriptor, formulario, informe Excel
y pauta) y por postulación del portal (`postulaciones/0001_Nombre/`: CV). Por defecto quedan en `backend/data/`.

Con la variable `AQUA_CARPETAS_DIR` esas carpetas se guardan en otra ubicación. Si es una carpeta sincronizada
con **Google Drive para escritorio**, Drive las sube solo. La base de datos SQLite **sigue en `backend/data`**,
porque una base dentro de una carpeta sincronizada se puede corromper.

## Configuración

1. Instala [Google Drive para escritorio](https://www.google.com/drive/download/) en el PC donde corre el backend
   e inicia sesión con la cuenta del proyecto.
2. En *Preferencias → Google Drive* elige **Duplicar archivos** (recomendado) o *Transmitir archivos*.
3. Crea en *Mi unidad* una carpeta `SIGMA-Aqua`.
4. En `backend/.env` agrega la ruta local de esa carpeta, por ejemplo:
   ```
   AQUA_CARPETAS_DIR=C:\Users\<usuario>\Mi unidad\SIGMA-Aqua   # modo Duplicar
   AQUA_CARPETAS_DIR=G:\Mi unidad\SIGMA-Aqua                    # modo Transmitir
   ```
5. Reinicia el backend.

- **Datos existentes:** mueve también `backend/data/solicitudes/` y `backend/data/postulaciones/` a la nueva
  carpeta. Las rutas guardadas en la base son relativas, así que los documentos se siguen encontrando.
- **Datos de demostración:** `npm run demo -- --confirmar` usa la misma carpeta. Si ya había carpetas allí,
  las mueve a `respaldo-<fecha>/` dentro de esa carpeta.
- **Otra unidad:** si la carpeta está en otra unidad (p. ej. `G:`), el backend copia los archivos y borra
  el temporal.
- **Privacidad:** son CV con datos personales. Comparte la carpeta de Drive solo con quien debe verlos.
