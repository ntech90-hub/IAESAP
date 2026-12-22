# Consulta Documental ESAP — Contratación Estatal (RAG + PWA)

Aplicación web progresiva (**PWA**) y responsiva para que administradores y funcionarios públicos consulten documentos técnicos y el libro de **Contratación Estatal** de la Escuela Superior de Administración Pública (**ESAP**), con respuestas contextualizadas en streaming, citas verificables a la fuente y controles de seguridad endurecidos.

> **Documentación detallada:**
> - [Guía completa de instalación, configuración y despliegue](docs/INSTALACION_Y_DESPLIEGUE.md)
> - [Arquitectura, API y guía de seguridad (OWASP / ISO 27001)](docs/SEGURIDAD_Y_ARQUITECTURA.md)

---

## Funcionalidades principales

- **Página inicial institucional ESAP** con identidad visual oficial (marzo 2026), logos oficiales en `/public/assets/`, modo claro/oscuro, constructor de preguntas y cumplimiento de la **Ley 1581 de 2012**.
- **Registro único e inicio de sesión persistente**: las personas se registran una sola vez (incluyendo correo electrónico y teléfono celular) y luego pueden volver a ingresar desde la pestaña **Iniciar sesión** usando **correo electrónico + teléfono celular + número de documento**, conservando su sesión mediante cookie `HttpOnly` segura y su última conversación.
- **PWA instalable y móvil-first**: manifiesto Web App, service worker (`vite-plugin-pwa`), íconos oficiales ESAP (incluyendo `maskable` y `apple-touch-icon.png`), botón de instalación con guía para Safari en iOS, aviso de pérdida de conexión y diseño adaptable a celulares (`100dvh`, áreas seguras y navegación móvil).
- **Gestión documental en formato original con AnythingLLM**:
  - **Documentos permanentes** (desde el panel de administración → *Workspaces*): se cargan en su formato original (PDF, Word, Excel, PowerPoint, ODT, ODS, ODP, CSV, TXT, MD, HTML, JSON, XML, RTF, EPUB) sin convertirlos a `.txt`, se indexan en AnythingLLM y se fijan (`update-pin`) para análisis integral.
  - **Alimentación temporal** (desde el chat): los archivos o referencias adjuntados por el usuario (incluyendo imágenes) se usan únicamente como contexto temporal de esa conversación y se eliminan automáticamente al borrar la fuente o la conversación.
  - **Modo híbrido de respaldo**: si AnythingLLM no está configurado, puede operar con fallback del lado servidor mediante Gemini o búsqueda extractiva local.
- **Panel administrativo modular**: gestión de workspaces, asignación multi-workspace de documentos, importación masiva de bibliografía CSV, verificación de integridad **SHA-256**, listado de usuarios, bitácora de auditoría encadenada y exportación segura a **CSV / JSON**.
- **Seguridad integral aplicada**:
  - Almacenamiento del navegador (`localStorage` / `sessionStorage`) cifrado con **AES-256-GCM** y llave no exportable en IndexedDB (`src/services/secureStorage.ts`). Los tokens de sesión **nunca** se guardan en `localStorage` ni `sessionStorage`.
  - Cifrado opcional en reposo para `data/store.json` con **AES-256-GCM** (`DATA_ENCRYPTION_KEY`).
  - Cabeceras HTTP de seguridad, `X-Request-Id`, `Cache-Control: no-store` en `/api/*`, límites de tasa por IP y endpoint, bloqueo temporal por cuenta tras 5 intentos fallidos, revocación de tokens en logout y verificación de origen.
  - Validación de firmas binarias (*magic bytes*) en cargas, permisos `0700`/`0600`, neutralización de fórmulas en CSV, bloqueo de llaves peligrosas (`__proto__`), validación de `:id` y restricción de URLs salientes.
  - Esquema **PostgreSQL 16 + `pgvector`** endurecido contra inyección SQL con restricciones estrictas, bitácora inmutable (*append-only*), **RLS** (*Row Level Security*), rol de mínimo privilegio `app_runtime`, helper parametrizado `server/db/safeQuery.ts` y suite de caja negra `database/tests/verify_migration_002.sql`.

---

## Arquitectura y estructura del proyecto

```text
.
├── server.ts                         # Entrada Express + Vite middleware (dev) / estáticos (prod)
├── server/
│   ├── config.ts                     # Configuración tipada desde variables de entorno
│   ├── auth.ts                       # JWT HS256, revocación (jti), cookies HttpOnly y scrypt
│   ├── security.ts                   # Headers/IDs, magic bytes, CSV seguro, AES-256-GCM, lockout
│   ├── validators.ts                 # Esquemas Zod (registro, login, chat, workspaces)
│   ├── store.ts                      # Persistencia local atómica (0600) y cadena de auditoría SHA-256
│   ├── fileStorage.ts                # Almacenamiento UUID confinado y mapa MIME/extensiones
│   ├── anythingllm.ts                # Integración AnythingLLM (formato original + update-pin)
│   ├── ollama.ts                     # Streaming SSE (AnythingLLM / Gemini / extractivo) y cola
│   ├── rag.ts                        # Extracción PDF/DOCX/XLSX/ODS, chunking y ranking
│   ├── types.ts                      # Tipos del backend
│   └── db/safeQuery.ts               # Helper SQL parametrizado + contexto RLS para PostgreSQL
├── src/
│   ├── App.tsx                       # Shell principal, tema cifrado y detección de sesión
│   ├── main.tsx                      # Punto de entrada React
│   ├── services/
│   │   ├── api.ts                    # Cliente HTTP (tokens solo en memoria + X-Requested-With)
│   │   └── secureStorage.ts          # Wrapper AES-256-GCM para localStorage / sessionStorage
│   ├── hooks/                        # usePWAInstall, useOnlineStatus
│   ├── schemas/                      # Validaciones de formulario (Zod)
│   └── components/
│       ├── ui/                       # EsapFooter, ModalDialog, PWAInstallButton, OfflineIndicator
│       ├── registration/             # LandingHeader, HeroIntro, QuestionBuilderSection, Login/Register
│       ├── chat/                     # ChatHeader, ChatSidebar, ChatComposer, etc.
│       └── admin/                    # AdminHeader, AdminLoginView, WorkspaceManager, DocumentAssigner
├── database/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql    # Esquema base PostgreSQL 16 + pgvector + HNSW
│   │   └── 002_security_hardening.sql# Restricciones estrictas, audit_logs inmutable, RLS, app_runtime
│   ├── prisma/schema.prisma          # Esquema Prisma sincronizado
│   └── tests/verify_migration_002.sql# Pruebas de caja negra BB-01 a BB-13
├── docker/                           # Dockerfile.app, docker-compose (base/cpu/gpu), nginx, ollama
├── public/                           # Logos oficiales ESAP e íconos PWA (192, 512, maskable, apple-touch)
├── docs/
│   ├── INSTALACION_Y_DESPLIEGUE.md     # Guía paso a paso de montaje y operación
│   └── SEGURIDAD_Y_ARQUITECTURA.md   # Controles de seguridad, matriz API y alineación ISO 27001
├── .env.example                      # Plantilla sin secretos reales
├── vite.config.ts                    # Vite 8 + Tailwind v4 + VitePWA
└── package.json                      # Scripts y dependencias
```

---

## Inicio rápido (desarrollo local)

1. **Instalar dependencias** (Node.js 22+ recomendado):
   ```bash
   npm install
   # o con Bun si utilizas bun.lock
   bun install
   ```
2. **Configurar variables de entorno**:
   ```bash
   cp .env.example .env
   ```
   Define al menos `SESSION_SECRET`, `ADMIN_SEED_EMAIL` y `ADMIN_SEED_PASSWORD` (mínimo 8 caracteres). Opcionalmente configura `DATA_ENCRYPTION_KEY` (mín. 32 caracteres) para cifrar `data/store.json` en reposo y las variables de `ANYTHINGLLM_*` o `GEMINI_API_KEY`.
3. **Ejecutar el servidor de desarrollo** (puerto `3000`):
   ```bash
   npm run dev
   ```
4. **Verificar tipos y compilar para producción**:
   ```bash
   npm run lint
   npm run build
   ```

Para el montaje con **Docker Compose** (GPU o CPU), migraciones **PostgreSQL 16 + `pgvector`**, ejecución de pruebas **BB-01..BB-13**, instalación **PWA** y solución de problemas, consulta [docs/INSTALACION_Y_DESPLIEGUE.md](docs/INSTALACION_Y_DESPLIEGUE.md).

---

## Scripts disponibles

| Script | Comando | Descripción |
|---|---|---|
| `dev` | `tsx server.ts` | Inicia Express + middleware de Vite en desarrollo (`PORT=3000`) |
| `build` | `vite build` | Compila el frontend, manifiesto PWA y Service Worker en `dist/` |
| `start` | `node server.ts` | Ejecuta el servidor en modo producción sirviendo `dist/` |
| `preview` | `vite preview` | Previsualiza el bundle estático de `dist/` |
| `lint` | `tsc --noEmit` | Verifica tipos TypeScript en frontend y backend |
| `clean` | `rm -rf dist server.js` | Limpia artefactos de compilación |

---

## Acceso al panel administrativo

En instalaciones nuevas sin archivo `data/store.json`, el primer administrador se crea únicamente si `ADMIN_SEED_PASSWORD` (mínimo 8 caracteres) está definido en las variables de entorno junto con `ADMIN_SEED_EMAIL` y `ADMIN_SEED_FULL_NAME`. **Nunca se usan contraseñas fijas en el código.**

---

## Cumplimiento Ley 1581 de 2012 (Colombia)

- Consentimiento informado obligatorio antes de registrar o iniciar conversaciones, guardando fecha/hora UTC, versión de la política (`v1.0`) e IP de origen.
- Acceso visible a la **Política de Tratamiento de Datos** desde el formulario inicial.
- Minimización de datos, verificación de integridad **SHA-256** de documentos y bitácora administrativa encadenada con detección de alteraciones.
