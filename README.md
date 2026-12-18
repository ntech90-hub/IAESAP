# Consulta Documental — Chat RAG con Gemma 4 12B y Ollama

Aplicación web para que administradores y funcionarios públicos colombianos consulten documentos técnicos del proyecto (PDF, DOCX, MD, TXT) con respuestas contextualizadas, streaming en tiempo real y citas verificables a la fuente.

## Arquitectura

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Hook Form + Zod, TanStack Query. Accesible (WCAG 2.1 AA) con modo claro/oscuro.
- **Backend**: Node.js + Express + TypeScript por capas (`server/config.ts`, `server/auth.ts`, `server/ollama.ts`, `server/rag.ts`, `server/store.ts`, `server.ts`).
- **Base de datos (producción)**: PostgreSQL 16 + `pgvector` (`vector(1024)` para `bge-m3`, índice HNSW, tabla `admins` y `audit_logs`). Migraciones en `/database/migrations/001_initial_schema.sql` y `/database/prisma/schema.prisma`.
- **IA Local**: Ollama en red interna Docker (`http://ollama:11434`, sin exposición al exterior) con `gemma4:12b` (chat) y `bge-m3` (embeddings).

## Sincronización con AnythingLLM

Las cargas desde React pasan por el backend: este mantiene la API key y agrega el documento al workspace configurado en `ANYTHINGLLM_CHAT_MODEL`. En el panel administrativo, la pestaña **Workspaces** permite crear workspaces en AnythingLLM y asignarles documentos listos. La asignación queda guardada en `data/store.json`; **Sincronizar documentos existentes** respeta esa asignación y envía al workspace configurado solo los documentos que aún no tienen uno.

La API administrativa incluye `GET /api/admin/workspaces`, `POST /api/admin/workspace` y `POST /api/admin/workspaces/:id/documents`. Todas las rutas requieren sesión de administrador. Los documentos se asignan a un único workspace desde la interfaz; un documento ya asignado no se puede mover desde ese formulario.

Los documentos históricos se envían como texto reconstruido de sus fragmentos almacenados, incluyendo página y sección. Las cargas nuevas y las referencias también se sincronizan automáticamente.

El workspace de AnythingLLM es la fuente base del chat, incluso cuando no hay documentos locales. Los archivos y referencias agregados desde React son fuentes locales adicionales y opcionales.

## Despliegue con Docker Compose

1. Copia el archivo de entorno y ajusta secretos:
   ```bash
   cp .env.example .env
   ```
2. **Con GPU NVIDIA (>= 12 GB VRAM)**:
   ```bash
   docker compose -f docker/docker-compose.yml -f docker/docker-compose.gpu.yml up -d --build
   ```
   - Recomendado: `OLLAMA_NUM_CTX=12288`, `OLLAMA_NUM_PARALLEL=2`, `gemma4:12b` (Q4_K_M o Q5_K_M).
3. **Solo CPU (>= 16 GB RAM)**:
   ```bash
   docker compose -f docker/docker-compose.yml -f docker/docker-compose.cpu.yml up -d --build
   ```
   - Recomendado: `OLLAMA_NUM_CTX=4096`, `OLLAMA_NUM_PARALLEL=1`, `gemma4:12b` (Q4_K_M máximo). La generación en CPU es significativamente más lenta (pocos tokens/segundo).

## Acceso al panel de administración

El primer administrador se inicializa desde las variables de entorno:
- `ADMIN_SEED_EMAIL` (por defecto en desarrollo: `admin@entidad.gov.co`)
- `ADMIN_SEED_PASSWORD` (por defecto en desarrollo: `Admin2026!Segura`)

**Importante**: Cambia estas credenciales antes de desplegar en producción.

## Cumplimiento Ley 1581 de 2012 (Colombia)

- Registro obligatorio de consentimiento informado con fecha/hora UTC, versión de la política e IP de origen.
- Enlace visible a la Política de Tratamiento de Datos antes de iniciar cualquier conversación.
- Minimización de datos y trazabilidad de auditoría administrativa (`audit_logs`).
