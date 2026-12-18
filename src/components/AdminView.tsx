import { useState, useEffect, type FormEvent } from 'react';
import {
  ArrowLeft,
  Upload,
  Trash2,
  Download,
  LogOut,
  Moon,
  Sun,
} from 'lucide-react';
import { api } from '../services/api';
import { EsapLogo } from './EsapLogo';
import type { AdminDocument, AdminProfile, AuditLogItem, UserProfile } from '../types';

interface AdminViewProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onBack: () => void;
}

type TabKey = 'documents' | 'users' | 'audit';

const STATUS_LABEL: Record<string, string> = {
  ready: 'Indexado',
  processing: 'Procesando',
  pending: 'Pendiente',
  needs_ocr: 'Requiere OCR',
  failed: 'Error',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function AdminView({ darkMode, onToggleTheme, onBack }: AdminViewProps) {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<TabKey>('documents');
  const [documents, setDocuments] = useState<AdminDocument[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [docName, setDocName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getAdminMe()
      .then((res) => {
        setAdmin(res.admin);
      })
      .catch(() => setAdmin(null))
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (admin) {
      void refreshData();
    }
  }, [admin]);

  async function refreshData() {
    try {
      const [docsRes, usersRes, auditRes] = await Promise.all([
        api.getAdminDocuments(),
        api.getAdminUsers(),
        api.getAdminAuditLogs(),
      ]);
      setDocuments(docsRes.documents);
      setUsers(usersRes.users);
      setAuditLogs(auditRes.logs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error cargando datos.');
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(email, password);
      setAdmin(res.admin);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Credenciales incorrectas.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Selecciona un archivo PDF, DOCX, MD o TXT.');
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await api.uploadDocument(selectedFile, docName);
      setFeedback(`Documento "${res.document.name}" procesado (${res.document.chunkCount} fragmentos).`);
      setDocName('');
      setSelectedFile(null);
      await refreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No fue posible cargar el documento.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteDoc(id: string) {
    setErrorMsg(null);
    setFeedback(null);
    try {
      await api.deleteDocument(id);
      setFeedback('Documento eliminado correctamente.');
      await refreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar el documento.');
    }
  }

  async function handleExport(format: 'csv' | 'json') {
    setErrorMsg(null);
    try {
      await api.downloadExport(format);
      setFeedback(`Exportación ${format.toUpperCase()} generada.`);
      await refreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No fue posible exportar.');
    }
  }

  async function handleLogout() {
    await api.adminLogout();
    setAdmin(null);
    setEmail('');
    setPassword('');
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Verificando sesión administrativa...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />
      <header className="border-b border-[#D8E0EA] bg-white dark:border-slate-800 dark:bg-[#0F2038]">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-6 px-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#333333] hover:text-[#0F62AC] whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver
            </button>
            <EsapLogo showVigilada derivedName="Administración" size="sm" />
          </div>
          <div className="flex items-center gap-3">
            {admin && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-red-700 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-red-400"
              >
                <LogOut className="h-4 w-4" />
                Cerrar sesión
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {!admin ? (
        <main className="mx-auto max-w-md px-6 py-16">
          <div className="rounded-lg border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-xl font-bold">Acceso administrativo</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Ingresa con tu cuenta de administrador para gestionar documentos, consultar usuarios y
              exportar registros de auditoría.
            </p>
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium">
                  Correo electrónico
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@entidad.gov.co"
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium">
                  Contraseña
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              {loginError && (
                <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                  {loginError}
                </p>
              )}
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-md bg-[#0F62AC] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] disabled:opacity-60"
              >
                {loggingIn ? 'Ingresando...' : 'Iniciar sesión'}
              </button>
            </form>
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h1 className="text-2xl font-bold">Gestión documental y auditoría</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Sesión iniciada como {admin.fullName} · {admin.email}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => handleExport('json')}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Exportar JSON
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit dark:bg-slate-800">
            {(
              [
                ['documents', `Documentos (${documents.length})`],
                ['users', `Usuarios (${users.length})`],
                ['audit', `Auditoría (${auditLogs.length})`],
              ] as Array<[TabKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {feedback && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          {tab === 'documents' && (
            <div className="space-y-8">
              <form
                onSubmit={handleUpload}
                className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-6 md:grid-cols-12 md:items-end dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="md:col-span-5">
                  <label htmlFor="doc-name" className="mb-1.5 block text-sm font-medium">
                    Nombre visible del documento
                  </label>
                  <input
                    id="doc-name"
                    type="text"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    placeholder="Ej. Manual de Contratación 2026"
                    className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-5">
                  <label htmlFor="doc-file" className="mb-1.5 block text-sm font-medium">
                    Archivo (PDF, DOCX, MD o TXT · máx. 20 MB)
                  </label>
                  <input
                    id="doc-file"
                    type="file"
                    accept=".pdf,.docx,.md,.txt"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-medium file:text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:file:bg-slate-800 dark:file:text-slate-100"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={uploading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#002E6D] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    {uploading ? 'Subiendo...' : 'Cargar'}
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Documento</th>
                      <th className="px-4 py-3 font-medium">Estado</th>
                      <th className="px-4 py-3 text-right font-medium">Fragmentos</th>
                      <th className="px-4 py-3 text-right font-medium">Tamaño</th>
                      <th className="px-4 py-3 font-medium">Indexado</th>
                      <th className="px-4 py-3 text-right font-medium">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {documents.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{d.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {d.originalFilename}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                          {STATUS_LABEL[d.status] ?? d.status}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {d.chunkCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {formatBytes(d.fileSizeBytes)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {formatDate(d.indexedAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(d.id)}
                            aria-label={`Eliminar ${d.name}`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Funcionario</th>
                    <th className="px-4 py-3 font-medium">Documento</th>
                    <th className="px-4 py-3 font-medium">Entidad y cargo</th>
                    <th className="px-4 py-3 font-medium">Consentimiento Ley 1581</th>
                    <th className="px-4 py-3 font-medium">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium">{u.fullName}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {u.documentType} {u.documentNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p>{u.entity}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{u.position}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDate(u.consentAcceptedAt)} · {u.consentVersion}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {u.consentIp}
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                        Aún no hay funcionarios registrados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'audit' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Fecha</th>
                    <th className="px-4 py-3 font-medium">Administrador</th>
                    <th className="px-4 py-3 font-medium">Acción</th>
                    <th className="px-4 py-3 font-medium">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDate(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-xs">{log.adminEmail ?? 'Sistema'}</td>
                      <td className="px-4 py-3 font-mono text-xs">{log.action}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {log.ipAddress ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
