# Guía de Instalación, Ejecución y Despliegue

Esta guía describe paso a paso cómo preparar el entorno, ejecutar **Consulta Documental ESAP** en desarrollo, integrarla con **AnythingLLM / Ollama / PostgreSQL 16**, verificar la migración de seguridad **002** y desplegarla en producción.

---

## 1. Requisitos previos

| Componente | Requisito recomendado | Uso |
|---|---|---|
| **Node.js** | `>= 22.x` | Runtime backend Express + compilación Vite |
| **Gestor de paquetes** | `npm` o `bun` | Instalación de dependencias (`bun.lock` incluido) |
| **Docker & Docker Compose** | v2+ | Despliegue de PostgreSQL, Ollama, Nginx y app |
| **Hardware (con GPU)** | NVIDIA >= 12 GB VRAM | Inferencia rápida con `gemma4:12b` |
| **Hardware (solo CPU)** | >= 16 GB RAM | Inferencia local en CPU (`Q4_K_M`, contexto 4096) |
| **PostgreSQL** (opcional en dev, recomendado en prod) | PostgreSQL 16 + `pgvector` + `pgcrypto` + `pg_trgm` | Persistencia relacional con búsqueda vectorial y RLS |
| **AnythingLLM** (opcional) | Instancia accesible con Developer API Key | Workspaces documentales con análisis completo |

---

## 2. Variables de entorno

Copia la plantilla antes de iniciar:

```bash
cp .env.example .env
```

**Nunca subas el archivo `.env` al repositorio.** Configura las variables según tu entorno:

| Variable | Requerida | Descripción |
|---|---|---|
| `PORT` | No | Puerto del servidor Node.js/Express (por defecto `3000`). |
| `NODE_ENV` | Sí (prod) | `development` o `production`. En `production` activa CSP estricta, HSTS, ocultamiento de errores internos y cookies `Secure`. |
| `APP_URL` | No | URL pública de la aplicación. |
| `SESSION_SECRET` | Sí (prod) | Secreto aleatorio de mínimo 32 caracteres para firmar JWT `HS256`. Si falta en dev se genera uno aleatorio en memoria al iniciar. |
| `DATA_ENCRYPTION_KEY` | Opcional | Clave (mín. 16–32+ caracteres) para cifrar `data/store.json` en reposo con **AES-256-GCM**. Si el archivo ya está cifrado, es obligatorio definirla para iniciar. |
| `USER_SESSION_TTL_SEC` | No | Vigencia de sesión de usuario en segundos (default: `2592000` = 30 días). |
| `ADMIN_SESSION_TTL_SEC` | No | Vigencia de sesión administrativa en segundos (default: `28800` = 8 horas). |
| `CORS_ORIGIN` | Opcional | Lista separada por comas de orígenes permitidos cuando frontend y backend operen en dominios distintos. Vacío = mismo origen. |
| `ADMIN_SEED_EMAIL` | En instalación nueva | Correo del primer administrador. |
| `ADMIN_SEED_FULL_NAME` | Opcional | Nombre visible del administrador inicial. |
| `ADMIN_SEED_PASSWORD` | En instalación nueva | Contraseña inicial (mínimo 8 caracteres). **Sin esta variable no se crea admin por defecto en bases nuevas.** |
| `ANYTHINGLLM_BASE_URL` | Opcional | Origen HTTP/HTTPS de AnythingLLM (sin `/api/v1` o con él, el backend lo normaliza). |
| `ANYTHINGLLM_API_KEY` | Si usa AnythingLLM | API Key de la Developer API (se mantiene solo en el servidor). |
| `ANYTHINGLLM_CHAT_MODEL` | Si usa AnythingLLM | Slug del workspace por defecto de AnythingLLM. |
| `ANYTHINGLLM_TEMPERATURE` | No | Temperatura de generación (0 a 1, default `0.15`). |
| `GEMINI_API_KEY` | Opcional | Fallback server-side cuando AnythingLLM no está configurado. |
| `DATABASE_URL` | Docker / PostgreSQL | Cadena de conexión PostgreSQL (`postgresql://...`). |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Docker / PostgreSQL | Credenciales de PostgreSQL (**reemplazar en producción**). |
| `OLLAMA_BASE_URL` | Docker / Ollama | URL interna de Ollama (ej. `http://ollama:11434`, nunca exponer públicamente). |
| `OLLAMA_CHAT_MODEL` / `OLLAMA_EMBED_MODEL` | Docker / Ollama | `gemma4:12b` y `bge-m3` (`1024` dimensiones). |
| `OLLAMA_NUM_CTX` / `OLLAMA_NUM_PARALLEL` | Docker / Ollama | Contexto y concurrencia según VRAM/RAM. |
| `DISABLE_HMR` | Solo proxy sin WS | Si vale `true`, desactiva el WebSocket HMR y usa transporte inactivo compatible con `vite-plugin-pwa` (evita errores de consola en previews detrás de proxy). |

Generación recomendada de secretos aleatorios:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 3. Ejecución local (desarrollo)

```bash
# 1. Instalar dependencias
npm install   # o: bun install

# 2. Verificar tipos
npm run lint

# 3. Levantar servidor Express + Vite en http://localhost:3000
npm run dev
```

Si ejecutas detrás de un proxy inverso que no reenvía WebSockets de HMR:

```bash
DISABLE_HMR=true npm run dev
```

Para comprobar el estado del backend:

```bash
curl http://localhost:3000/api/health
```

---

## 4. Compilación y ejecución en producción (sin Docker)

```bash
npm run lint
npm run build
NODE_ENV=production PORT=3000 npm start
```

- `npm run build` genera los estáticos optimizados, `dist/manifest.webmanifest` y `dist/sw.js`.
- `npm start` ejecuta `server.ts` sirviendo `dist/` y todas las rutas `/api/*`.
- En producción se recomienda ubicar un proxy inverso (Nginx, Caddy, Cloudflare o Load Balancer cloud) con **TLS 1.3**, redirección HTTP→HTTPS y WAF delante del puerto `3000`.

---

## 5. Despliegue con Docker Compose

Los archivos están en `/docker/`:

- `docker/docker-compose.yml`: base (`postgres` con `pgvector/pgvector:pg16`, `ollama`, `ollama-init`, `app`, `nginx`).
- `docker/docker-compose.gpu.yml`: perfil GPU NVIDIA (>= 12 GB VRAM).
- `docker/docker-compose.cpu.yml`: perfil solo CPU (>= 16 GB RAM).

> **Seguridad de red:** `postgres` y `ollama` corren únicamente en `internal_net` (`internal: true`), sin puertos expuestos al exterior. Solo `nginx` publica el puerto de entrada.

1. Copia y completa `.env` con secretos reales (`POSTGRES_PASSWORD`, `SESSION_SECRET`, `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`).
2. **Con GPU NVIDIA**:
   ```bash
   docker compose -f docker/docker-compose.yml -f docker/docker-compose.gpu.yml up -d --build
   ```
   Ajuste sugerido: `OLLAMA_NUM_CTX=12288`, `OLLAMA_NUM_PARALLEL=2`.
3. **Solo CPU**:
   ```bash
   docker compose -f docker/docker-compose.yml -f docker/docker-compose.cpu.yml up -d --build
   ```
   Ajuste sugerido: `OLLAMA_NUM_CTX=4096`, `OLLAMA_NUM_PARALLEL=1`.
4. Verificar contenedores y logs:
   ```bash
   docker compose -f docker/docker-compose.yml ps
   docker compose -f docker/docker-compose.yml logs -f app
   ```

---

## 6. Configuración de AnythingLLM (formatos originales)

1. Despliega AnythingLLM y crea una **API Key** en *Settings → Developer API*.
2. Crea al menos un workspace (o créalo luego desde el panel administrativo → **Workspaces**).
3. Configura en `.env`:
   ```env
   ANYTHINGLLM_BASE_URL="http://localhost:3001"
   ANYTHINGLLM_API_KEY="tu-api-key"
   ANYTHINGLLM_CHAT_MODEL="slug-del-workspace"
   ```
4. **Flujo de documentos**:
   - **Permanentes** (admin → *Documentos* / *Workspaces*): se suben en su formato original (`.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, `.odt`, `.ods`, `.odp`, `.csv`, `.txt`, `.md`, `.html`, `.json`, `.xml`, `.rtf`, `.epub`), se indexan con `/update-embeddings` y se fijan con `/update-pin` (cuando tienen <= 35 fragmentos) para análisis completo.
   - **Temporales** (chat → botón *Agregar fuente*): además de documentos, admiten imágenes (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`). Se alojan en una carpeta `temporales-*` y se eliminan de AnythingLLM y del disco al borrar la fuente o la conversación.
   - Si no hay AnythingLLM configurado, el servidor usa `GEMINI_API_KEY` (si existe) o respuestas extractivas locales sobre los fragmentos indexados.

---

## 7. Base de datos PostgreSQL 16 + `pgvector` y pruebas de caja negra

Al levantar `postgres` por primera vez con Docker Compose, los scripts en `database/migrations/` se ejecutan automáticamente en orden:

1. `database/migrations/001_initial_schema.sql` — extensiones (`pgcrypto`, `vector`, `pg_trgm`), tablas, índices HNSW y triggers `updated_at`.
2. `database/migrations/002_security_hardening.sql` — columnas de identidad/auditoría, restricciones estrictas de email y teléfono, `audit_logs` de solo inserción, función `app_search_chunks`, políticas **RLS** fail-closed y rol de mínimo privilegio `app_runtime`.

### Ejecución manual y validación (BB-01 a BB-13)

Sobre una **base de datos desechable** PostgreSQL 16 + `pgvector`:

```bash
export TEST_DATABASE_URL="postgresql://usuario:clave@localhost:5432/esap_test"

# BB-01: aplicar 001 y 002 en esquema limpio
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/001_initial_schema.sql
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/002_security_hardening.sql

# BB-02: verificar idempotencia reaplicando 002
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/002_security_hardening.sql

# BB-03 a BB-13: ejecutar suite de caja negra (termina en ROLLBACK)
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f database/tests/verify_migration_002.sql
```

Si algún escenario falla, el script aborta con un mensaje indicando el ID (`BB-03` .. `BB-13`). Cuando todos pasan, imprime avisos `PASS` para cada bloque.

> **Importante:** En producción, la aplicación debe conectarse usando el rol `app_runtime` (con contraseña propia asignada mediante bóveda de secretos), **no** con el usuario propietario/superusuario.

### Sincronización Prisma

El esquema sincronizado vive en `database/prisma/schema.prisma`. Si generas cliente Prisma en tu flujo CI/CD:

```bash
npx prisma validate --schema=database/prisma/schema.prisma
```

---

## 8. Instalación como PWA y uso móvil

- **Android / Chrome / Edge**: aparecerá el botón **Instalar** en el encabezado de la landing, chat o panel admin (también desde el menú del navegador → *Instalar aplicación*).
- **iOS / iPadOS (Safari)**: al pulsar **Instalar** se muestra la guía visual: *Compartir* → *Agregar a pantalla de inicio*.
- **Sin conexión**: un aviso superior indica automáticamente cuando se pierde o recupera conectividad.
- **Íconos oficiales** en `public/`: `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png` y `apple-touch-icon.png`.

---

## 9. Solución de problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| No se puede iniciar sesión como admin en una instalación nueva | `ADMIN_SEED_PASSWORD` vacío o < 8 caracteres | Configúralo en `.env`, borra `data/store.json` (solo en instalación nueva) y reinicia. |
| Error `falta DATA_ENCRYPTION_KEY en el entorno` al arrancar | `data/store.json` fue cifrado con `DATA_ENCRYPTION_KEY` y la variable ya no está presente | Restaura exactamente la misma `DATA_ENCRYPTION_KEY` en `.env`. |
| Error de WebSocket / `SendBeforeConnectError` en consola de desarrollo | Proxy inverso sin soporte de WS para HMR | Ejecuta con `DISABLE_HMR=true npm run dev`. |
| AnythingLLM devuelve error al subir/fijar documentos | URL incorrecta, API Key vencida o slug de workspace inexistente | Verifica `ANYTHINGLLM_BASE_URL`, `ANYTHINGLLM_API_KEY` y el slug exacto en *Workspaces*. |
| Al subir un `.pdf` o `.docx` responde error de firma inválida | El contenido binario real no coincide con la extensión o es un ejecutable | Verifica que el archivo no esté corrupto ni renombrado manualmente. |
| Alerta en `bun audit` / `npm audit` por `xlsx@0.18.5` | Avisos públicos conocidos sobre SheetJS `0.18.5` en registro npm | Evalúa migrar a una versión parcheada oficial de SheetJS o parser alternativo antes de producción. |
| La app no actualiza tras cambiar assets PWA | Service Worker cacheado en el navegador | Recarga forzada o limpia el registro en DevTools → *Application → Service Workers*. |
