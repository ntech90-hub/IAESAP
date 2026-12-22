# Arquitectura, API y Seguridad (OWASP / ISO/IEC 27001)

Este documento resume los controles de seguridad implementados en el código de **Consulta Documental ESAP**, el inventario de endpoints REST y los controles externos de nube/gobierno requeridos para una operación alineada con **OWASP** e **ISO/IEC 27001**.

---

## 1. Controles implementados en la aplicación

### 1.1 Perímetro HTTP y resiliencia
- `X-Powered-By` deshabilitado.
- `X-Request-Id` en cada respuesta para trazabilidad y correlación en bitácoras de auditoría.
- Cabeceras de seguridad (`server.ts`):
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `X-Content-Type-Options: nosniff`
  - `Cache-Control: no-store` y `Pragma: no-cache` en todo `/api/*`
  - `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`) y `Content-Security-Policy` estricta en modo producción (`NODE_ENV=production`).
- Límites de tasa por IP (`express-rate-limit`):
  - General `/api/*`: `120` req / minuto
  - Chat (`POST /api/conversations/:id/messages`): `20` req / minuto
  - Autenticación (`/api/auth/register`, `/api/auth/login`, `/api/admin/login`): `20` req / 15 min
  - Carga de archivos (`/api/sources/upload`, `/api/admin/documents`): `25` req / 15 min
  - Exportación (`/api/admin/export`): `10` req / 15 min
- Bloqueo temporal por cuenta (`AccountLockoutTracker`): `5` intentos fallidos en 15 minutos bloquean la cuenta por 15 minutos (`HTTP 429` + `Retry-After`).
- Ocultamiento de mensajes internos de error cuando `NODE_ENV=production`.

### 1.2 Identidad, sesiones y almacenamiento del navegador
- **Tokens**: JWT firmados con `HS256` (validación explícita del algoritmo en `verifyToken`), identificador único `jti` y **revocación inmediata** en servidor al cerrar sesión (`/api/auth/logout`, `/api/admin/logout`).
- **Vigencia diferenciada**: `30` días por defecto para usuarios finales (`USER_SESSION_TTL_SEC`) y `8` horas para administradores (`ADMIN_SESSION_TTL_SEC`).
- **Cookies seguras**: `HttpOnly; Secure; SameSite=None; Partitioned` sobre HTTPS (`trust proxy = 1`) y `HttpOnly; SameSite=Lax` en localhost HTTP. Verificación de `Origin` / `X-Requested-With: fetch` en mutaciones autenticadas por cookie.
- **Passwords de administración**: hashing con `scrypt` + sal aleatoria de 16 bytes + comparación en tiempo constante (`crypto.timingSafeEqual`). En correos administrativos inexistentes se ejecuta un hash ficticio para mitigar enumeración por tiempo.
- **Registro protegido**: `POST /api/auth/register` devuelve `409 Conflict` si el documento ya existe con correo o teléfono distintos, evitando sobrescribir cuentas.
- **Cifrado de `localStorage` y `sessionStorage`** (`src/services/secureStorage.ts`):
  - Utiliza **Web Crypto API (AES-256-GCM)** con llave **no exportable** almacenada en IndexedDB y vector aleatorio de 96 bits por entrada (`enc:v1:<iv>:<ciphertext>`).
  - Solo almacena preferencias de interfaz (`cd_theme`, indicador `cd_has_registered`); los tokens viven exclusivamente en memoria JS y cookies `HttpOnly`.
  - Detecta y elimina automáticamente entradas manipuladas y purga llaves legadas en texto plano.

### 1.3 Integridad de datos, archivos y base de datos
- **Cifrado opcional en reposo** de `data/store.json` mediante `DATA_ENCRYPTION_KEY` (**AES-256-GCM** + `scrypt` con sal aleatoria por guardado, escritura atómica y permisos `0600`).
- **Archivos subidos** (`server/fileStorage.ts` + `server/security.ts`):
  - Nombres UUID aleatorios confinados dentro de `data/uploads/` (comprobación `path.resolve` + `path.sep`).
  - Permisos `0700` en directorios y `0600` en archivos.
  - Lista blanca de extensiones/MIME y verificación de **firma binaria (*magic bytes*)** rechazando ejecutables (`MZ`, `ELF`, `Mach-O`, `#!`) y archivos cuyo contenido no corresponda a la extensión (PDF, Office, PNG, JPEG, GIF, WEBP).
  - Verificación de integridad **SHA-256** bajo demanda en `GET /api/admin/documents/:id/verify-integrity`.
- **Anti-inyección SQL y mínimo privilegio** (`database/migrations/002_security_hardening.sql` + `server/db/safeQuery.ts`):
  - Consultas exclusivamente parametrizadas (`$1, $2...`) con rechazo de comentarios (`--`, `/*`), sentencias encadenadas (`;`), palabras DDL peligrosas y parámetros `undefined`.
  - Listas blancas obligatorias para nombres de columnas y ordenamiento (`assertAllowedColumn`, `assertSortDirection`).
  - Restricciones estrictas en PostgreSQL para correo, teléfono, `checksum_sha256`, `entry_hash` y `scope`.
  - **Row Level Security (RLS)** fail-closed en `users`, `conversations`, `messages`, `documents`, `document_chunks` y `audit_logs`, exigiendo contexto de rol válido y limpiando espacios en `app.current_user_id`.
  - Bitácora `audit_logs` inmutable por **trigger** (`BEFORE UPDATE OR DELETE`) y por privilegios revocados al rol `app_runtime`.
- **Bitácora encadenada en la app**: cada evento registra `prevHash`, `entryHash` (SHA-256), `requestId`, IP y bandera `afterHours` (fuera de 06:00–22:00 COT). Verificable vía `GET /api/admin/audit-logs/verify`.
- **Exportación CSV segura**: `escapeCsvCell` neutraliza fórmulas (`=`, `+`, `-`, `@`, `\t`, `\r`) antes de entrecomillar.
- **Protección de peticiones externas y payloads**: `validateOutboundUrl` restringe esquemas a HTTP/HTTPS, bloquea direcciones de metadatos de nube (`169.254.169.254`, `metadata.google.internal`, `fe80:`) y usa `redirect: 'manual'`. Middleware en `/api` rechaza propiedades `__proto__`, `constructor` y `prototype`, y `app.param('id', ...)` valida identificadores de ruta.

---

## 2. Inventario de endpoints REST

### Públicos (sin sesión)
| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/health` | Estado del servicio y motor activo (`anythingllm`, `ollama` o `hybrid`). |
| `GET` | `/api/entities?q=` | Sugerencias de entidades para el formulario inicial. |
| `GET` | `/api/workspaces` | Listado público de temáticas (workspaces) disponibles. |
| `POST` | `/api/auth/register` | Registro único con validación Zod y consentimiento Ley 1581. |
| `POST` | `/api/auth/login` | Inicio de sesión con correo + teléfono + número de documento. |
| `POST` | `/api/auth/logout` | Revocación de token y limpieza de cookie de usuario. |
| `POST` | `/api/admin/login` | Inicio de sesión administrativo con verificación de contraseña y lockout. |
| `POST` | `/api/admin/logout` | Revocación de token y limpieza de cookie administrativa. |

### Usuario autenticado (`requireUser`)
| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/auth/me` | Perfil del usuario autenticado. |
| `GET` | `/api/documents` | Documentos permanentes listos y temporales propios. |
| `GET` | `/api/documents/:id/chunks` | Fragmentos indexados de una fuente autorizada. |
| `POST` | `/api/sources/upload` | Carga de archivo **temporal** para el chat actual (con validación de firma). |
| `POST` | `/api/sources/reference` | Agrega referencia bibliográfica **temporal** de texto. |
| `DELETE` | `/api/sources/:id` | Elimina una fuente temporal propia (local y en AnythingLLM). |
| `GET` | `/api/conversations` | Conversaciones del usuario actual. |
| `POST` | `/api/conversations` | Crea nueva conversación. |
| `GET` | `/api/conversations/:id/messages` | Mensajes de una conversación propia. |
| `DELETE` | `/api/conversations/:id` | Elimina conversación propia y limpia sus fuentes temporales. |
| `POST` | `/api/conversations/:id/messages` | Envía pregunta y transmite respuesta por SSE. |

### Administración (`requireAdmin`)
| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/admin/me` | Perfil del administrador autenticado. |
| `GET` | `/api/admin/anythingllm/accepted-file-types` | Extensiones aceptadas localmente y por AnythingLLM. |
| `GET` | `/api/admin/workspaces` | Lista workspaces y conteo de documentos. |
| `POST` | `/api/admin/workspace` / `/api/admin/workspaces` | Crea un workspace en AnythingLLM y localmente. |
| `DELETE` | `/api/admin/workspaces/:id` | Elimina workspace local y desvincula documentos. |
| `POST` | `/api/admin/workspaces/:id/documents` | Asigna documentos a un workspace y sincroniza. |
| `GET` | `/api/admin/documents` | Lista documentos (permanentes/temporales) sin exponer rutas internas. |
| `POST` | `/api/admin/documents` | Carga documento **permanente** en formato original y sincroniza. |
| `POST` | `/api/admin/documents/sync-anythingllm` | Sincroniza documentos permanentes existentes. |
| `POST` | `/api/admin/bibliography/import` | Importa referencias bibliográficas masivas desde CSV. |
| `DELETE` | `/api/admin/documents/:id` | Elimina documento y sus referencias en AnythingLLM. |
| `GET` | `/api/admin/documents/:id/verify-integrity` | Recalcula y compara el hash **SHA-256** del archivo en disco. |
| `GET` | `/api/admin/users` | Lista usuarios registrados. |
| `GET` | `/api/admin/audit-logs` | Últimos 150 eventos de auditoría. |
| `GET` | `/api/admin/audit-logs/verify` | Verifica la cadena de hashes **SHA-256** de `audit_logs`. |
| `GET` | `/api/admin/export?format=csv\|json` | Exportación protegida contra fórmulas CSV y auditada. |

---

## 3. Controles externos (infraestructura nube y SGSI ISO/IEC 27001)

Los siguientes requisitos deben implementarse y evidenciarse **fuera del código de la aplicación**:

| Dominio | Control requerido | Evidencia para auditoría |
|---|---|---|
| **Perímetro y red** | CDN + WAF gestionado (reglas SQLi/XSS/bots/geo), mitigación DDoS, TLS 1.3 en borde con rotación automática, redirección HTTP→HTTPS, subredes privadas para RDS/PostgreSQL y Ollama, acceso VPN/bastión con MFA | Reglas WAF activas, reporte SSL/TLS, diagramas VPC y pruebas de no exposición |
| **Identidad corporativa** | IdP OIDC/OAuth 2.0 con MFA para administradores, revisión periódica de privilegios | Registros IAM y actas de recertificación |
| **Datos y respaldo** | Cifrado KMS en RDS y almacenamiento de objetos, escaneo antimalware (ClamAV/cloud) previo al archivado permanente, respaldos cifrados y pruebas periódicas de restauración (RPO/RTO) | Configuración KMS, logs de escaneo y actas de restauración |
| **Monitoreo y SIEM** | Ingesta centralizada de logs (`X-Request-Id`, `audit_logs`, eventos `USER_LOGIN_LOCKED`, `ADMIN_LOGIN_FAILED`, `afterHours`) con alertas automatizadas | Tableros SIEM y alertas configuradas |
| **CI/CD y pruebas** | SAST, DAST, SCA automatizados, reemplazo/actualización planificada de `xlsx@0.18.5`, ejecución periódica de `database/tests/verify_migration_002.sql` y prueba de intrusión acotada | Reportes de pipeline y resultados de pruebas |
| **Gobierno ISO 27001** | Alcance SGSI y SOA, segregación de funciones, acuerdos de confidencialidad, retención alineada a TRD, playbooks de incidentes y simulacros | Matriz de riesgos, SOA firmado, playbooks y actas de simulacro |

---

## 4. Secuencia recomendada de puesta en producción

1. **Semanas 1–2 (Línea base)**: perímetro TLS 1.3 + WAF, subredes privadas para PostgreSQL/Ollama, bóveda de secretos (`SESSION_SECRET`, `DATA_ENCRYPTION_KEY`, credenciales DB y admin) y acceso administrativo por VPN + MFA.
2. **Semanas 3–4 (Integración y validación)**: aplicar migraciones `001` y `002` en staging, ejecutar `database/tests/verify_migration_002.sql` (**BB-01..BB-13**), conectar AnythingLLM y activar ingesta de logs al SIEM.
3. **Semanas 5–6 (Gobierno y verificación)**: escaneos SAST/DAST/SCA, evaluación de `xlsx`, simulacro de restauración de backups, prueba de intrusión acotada y consolidación de evidencias ISO/IEC 27001.
