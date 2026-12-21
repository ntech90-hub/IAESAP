import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  ArrowLeft,
  Moon,
  Sun,
  LogOut,
  FileText,
  Upload,
  RefreshCw,
  Trash2,
  HardDrive,
  Link2,
  Users,
  ShieldCheck,
  Download,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { api } from '../services/api';
import { EsapLogo } from './EsapLogo';
import UserManagement from './admin/UserManagement';
import WorkspaceManager from './admin/WorkspaceManager';
import DocumentAssigner from './admin/DocumentAssigner';
import type {
  AdminDocument,
  AdminProfile,
  AdminWorkspace,
  AuditLogItem,
  UserProfile,
} from '../types';

interface AdminViewProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onBack: () => void;
}

type AdminTab = 'documents' | 'workspaces' | 'assign' | 'users' | 'audit';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminView({ darkMode, onToggleTheme, onBack }: AdminViewProps) {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('documents');

  // Login form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Admin data
  const [loadingData, setLoadingData] = useState(false);
  const [documents, setDocuments] = useState<AdminDocument[]>([]);
  const [workspaces, setWorkspaces] = useState<AdminWorkspace[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Document actions
  const [uploadName, setUploadName] = useState('');
  const [uploadWorkspaceIds, setUploadWorkspaceIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api
      .getAdminMe()
      .then((res) => setAdmin(res.admin))
      .catch(() => setAdmin(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (admin) {
      void refreshData();
    }
  }, [admin]);

  async function refreshData() {
    setLoadingData(true);
    try {
      const [docsRes, wsRes, usersRes, logsRes] = await Promise.all([
        api.getAdminDocuments(),
        api.getAdminWorkspaces(),
        api.getAdminUsers(),
        api.getAdminAuditLogs(),
      ]);
      setDocuments(docsRes.documents ?? []);
      setWorkspaces(wsRes.workspaces ?? []);
      setUsers(usersRes.users ?? []);
      setAuditLogs(logsRes.logs ?? []);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Error cargando datos de administración.',
      });
    } finally {
      setLoadingData(false);
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(email.trim(), password);
      setAdmin(res.admin);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Credenciales inválidas.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await api.adminLogout();
    setAdmin(null);
    setDocuments([]);
    setWorkspaces([]);
    setUsers([]);
    setAuditLogs([]);
    setBanner(null);
  }

  async function handleUploadDocument(file: File | null) {
    if (!file) return;
    setUploading(true);
    setBanner(null);
    try {
      const res = await api.uploadDocument(file, uploadName, uploadWorkspaceIds);
      setUploadName('');
      setUploadWorkspaceIds([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      const syncText =
        res.sync && res.sync.failed > 0
          ? ` (advertencia: ${res.sync.errors[0]?.error ?? 'no sincronizado con AnythingLLM'})`
          : '';
      setBanner({
        kind: res.sync?.failed ? 'error' : 'success',
        text: `Documento permanente "${res.document.name}" registrado en su formato original${syncText}.`,
      });
      await refreshData();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No fue posible cargar el documento.',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleImportCsv(file: File | null) {
    if (!file) return;
    setImportingCsv(true);
    setBanner(null);
    try {
      const res = await api.importBibliographyCsv(file);
      if (csvInputRef.current) csvInputRef.current.value = '';
      setBanner({
        kind: res.sync.failed > 0 ? 'error' : 'success',
        text: `CSV procesado: ${res.imported} importada(s), ${res.skipped} omitida(s). Sincronizadas en AnythingLLM: ${res.sync.synced}/${res.sync.total}.`,
      });
      await refreshData();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No fue posible importar el archivo CSV.',
      });
    } finally {
      setImportingCsv(false);
    }
  }

  async function handleSyncAll() {
    setSyncing(true);
    setBanner(null);
    try {
      const { sync } = await api.syncDocumentsToAnythingLLM();
      setBanner({
        kind: sync.failed > 0 ? 'error' : 'success',
        text: `Sincronización finalizada: ${sync.synced} correcto(s), ${sync.failed} con error de ${sync.total} documento(s).${
          sync.errors[0] ? ` Primer error: ${sync.errors[0].error}` : ''
        }`,
      });
      await refreshData();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Error sincronizando con AnythingLLM.',
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleDeleteDocument(id: string) {
    setBanner(null);
    try {
      await api.deleteDocument(id);
      setConfirmDeleteDocId(null);
      setBanner({ kind: 'success', text: 'Documento eliminado correctamente.' });
      await refreshData();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No fue posible eliminar el documento.',
      });
    }
  }

  async function handleExport(format: 'csv' | 'json') {
    setExporting(format);
    setBanner(null);
    try {
      await api.downloadExport(format);
      setBanner({ kind: 'success', text: `Exportación ${format.toUpperCase()} generada.` });
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No fue posible exportar las conversaciones.',
      });
    } finally {
      setExporting(null);
    }
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] dark:bg-[#0A1628]">
        <LoaderCircle className="h-8 w-8 animate-spin text-[#0F62AC] dark:text-[#69D4FF]" />
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
        <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />
        <header className="border-b border-[#D8E0EA] bg-white dark:border-slate-800 dark:bg-[#0F2038]">
          <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-6">
            <EsapLogo showVigilada derivedName="Administración" size="md" />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8E0EA] px-3 py-1.5 text-sm font-semibold text-[#002E6D] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="rounded-md p-2 text-[#333333] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full flex-1 max-w-md items-center px-6 py-12">
          <section className="w-full rounded-lg border border-[#D8E0EA] bg-white p-8 dark:border-slate-800 dark:bg-[#0F2038]">
            <h1 className="text-xl font-bold text-[#002E6D] dark:text-white">
              Acceso administrativo
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Ingresa con tu cuenta de administrador para gestionar documentos, workspaces y auditoría.
            </p>

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="admin-email" className="mb-1.5 block text-sm font-semibold">
                  Correo electrónico
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@entidad.gov.co"
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-sm font-semibold">
                  Contraseña
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {loginError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loggingIn}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] disabled:opacity-50"
              >
                {loggingIn && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {loggingIn ? 'Verificando...' : 'Ingresar al panel'}
              </button>
            </form>
          </section>
        </main>
      </div>
    );
  }

  const workspaceMap = new Map(workspaces.map((ws) => [ws.id, ws.name]));

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof FileText }> = [
    { id: 'documents', label: `Documentos (${documents.length})`, icon: FileText },
    { id: 'workspaces', label: `Workspaces (${workspaces.length})`, icon: HardDrive },
    { id: 'assign', label: 'Asignación', icon: Link2 },
    { id: 'users', label: `Funcionarios (${users.length})`, icon: Users },
    { id: 'audit', label: `Auditoría (${auditLogs.length})`, icon: ShieldCheck },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />
      <header className="border-b border-[#D8E0EA] bg-white dark:border-slate-800 dark:bg-[#0F2038]">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-6">
          <EsapLogo showVigilada derivedName="Administración" size="md" />
          <div className="flex items-center gap-3">
            <span className="hidden text-right text-xs sm:block">
              <strong className="block text-[#002E6D] dark:text-white">{admin.fullName}</strong>
              <span className="text-slate-500 dark:text-slate-400">{admin.email}</span>
            </span>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8E0EA] px-3 py-1.5 text-xs font-semibold text-[#002E6D] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="rounded-md p-2 text-[#333333] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full flex-1 max-w-6xl space-y-6 px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D8E0EA] dark:border-slate-800">
          <nav className="flex flex-wrap gap-1" aria-label="Secciones de administración">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
                      : 'border-transparent text-slate-600 hover:text-[#002E6D] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => refreshData()}
            disabled={loadingData}
            className="mb-2 inline-flex items-center gap-1.5 rounded-md border border-[#D8E0EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#002E6D] hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {banner && (
          <div
            role={banner.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm ${
              banner.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.kind === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline"
            >
              Cerrar
            </button>
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="space-y-6">
            <section className="grid grid-cols-1 gap-4 rounded-lg border border-[#D8E0EA] bg-white p-6 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#0F2038]">
              <div className="space-y-3 lg:col-span-2">
                <div>
                  <h2 className="text-lg font-bold text-[#002E6D] dark:text-white">
                    Cargar documento permanente al workspace
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    Se conserva y envía en su formato original: PDF, Word, Excel, PowerPoint, CSV, TXT, MD, HTML, JSON, XML, RTF, ODT, ODS, ODP o EPUB.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={uploadName}
                    onChange={(e) => setUploadName(e.target.value)}
                    placeholder="Nombre visible (opcional)"
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <div
                    aria-label="Workspaces destino"
                    className="max-h-28 overflow-y-auto rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {workspaces.length === 0 ? (
                      <span className="text-xs text-slate-500">Sin workspaces disponibles</span>
                    ) : (
                      workspaces.map((ws) => (
                        <label key={ws.id} className="flex items-center gap-2 py-1">
                          <input
                            type="checkbox"
                            checked={uploadWorkspaceIds.includes(ws.id)}
                            onChange={(e) =>
                              setUploadWorkspaceIds((current) =>
                                e.target.checked
                                  ? [...current, ws.id]
                                  : current.filter((id) => id !== ws.id),
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-[#0F62AC]"
                          />
                          <span className="truncate">{ws.name} ({ws.slug})</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.html,.htm,.json,.xml,.rtf,.odt,.ods,.odp,.epub"
                    className="hidden"
                    onChange={(e) => void handleUploadDocument(e.target.files?.[0] ?? null)}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-bold text-white hover:bg-[#002E6D] disabled:opacity-50"
                  >
                    {uploading ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    {uploading ? 'Subiendo archivo original...' : 'Subir archivo permanente'}
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-end gap-2 border-t border-[#D8E0EA] pt-4 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0 dark:border-slate-800">
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => void handleImportCsv(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  disabled={importingCsv}
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-[#0F62AC] bg-white px-3.5 py-2 text-xs font-bold text-[#0F62AC] hover:bg-[#0F62AC]/5 disabled:opacity-50 dark:border-[#3C8CDC] dark:bg-transparent dark:text-[#69D4FF] dark:hover:bg-[#3C8CDC]/10"
                >
                  {importingCsv ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                  )}
                  {importingCsv ? 'Importando CSV...' : 'Importar bibliografía (CSV)'}
                </button>
                <button
                  type="button"
                  disabled={syncing || documents.length === 0}
                  onClick={() => void handleSyncAll()}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-[#D8E0EA] bg-[#F5F7FA] px-3.5 py-2 text-xs font-bold text-[#002E6D] hover:bg-slate-200/70 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {syncing ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {syncing ? 'Sincronizando...' : 'Sincronizar todo con AnythingLLM'}
                </button>
              </div>
            </section>

            <section className="rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
              <h2 className="mb-4 text-lg font-bold text-[#002E6D] dark:text-white">
                Documentos cargados ({documents.length})
              </h2>
              {documents.length === 0 ? (
                <div className="rounded-md border border-dashed border-[#CCCCCC] p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  No hay documentos cargados todavía.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border border-[#D8E0EA] dark:border-slate-800">
                  <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead className="bg-[#F5F7FA] text-xs font-bold uppercase tracking-wide text-[#002E6D] dark:bg-slate-900 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3">Documento</th>
                        <th className="px-4 py-3">Tipo</th>
                        <th className="px-4 py-3">Estado</th>
                        <th className="px-4 py-3">Workspace</th>
                        <th className="px-4 py-3">AnythingLLM</th>
                        <th className="px-4 py-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D8E0EA] dark:divide-slate-800">
                      {documents.map((doc) => {
                        const isTemp = doc.scope === 'temporary';
                        return (
                        <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#002E6D] dark:text-white">
                              {doc.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                              <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                {doc.sourceKind ?? 'DOC'}
                              </span>
                              <span>{doc.originalFilename}</span>
                              <span>· {formatBytes(doc.fileSizeBytes)}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={
                                isTemp
                                  ? 'rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'rounded bg-[#0F62AC]/10 px-2 py-0.5 text-[11px] font-bold text-[#0F62AC] dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]'
                              }
                            >
                              {isTemp ? 'Temporal (chat)' : 'Permanente'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={
                                doc.status === 'ready'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : doc.status === 'failed' || doc.status === 'needs_ocr'
                                    ? 'text-red-700 dark:text-red-400'
                                    : 'text-amber-700 dark:text-amber-400'
                              }
                            >
                              {doc.status === 'ready'
                                ? 'Listo'
                                : doc.status === 'needs_ocr'
                                  ? 'Requiere OCR'
                                  : doc.status === 'failed'
                                    ? 'Error'
                                    : 'Procesando'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {isTemp
                              ? 'Solo sesión de chat'
                              : (doc.workspaceIds?.length
                                  ? doc.workspaceIds
                                      .map((workspaceId) => workspaceMap.get(workspaceId) ?? 'Desconocido')
                                      .join(', ')
                                  : doc.workspaceId
                                    ? workspaceMap.get(doc.workspaceId) ?? 'Desconocido'
                                    : 'Sin asignar')}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {doc.anythingLLMDocPath?.includes(`consulta-documental-${doc.id}.txt`) ? (
                              <span
                                title="Este registro antiguo quedó como TXT en AnythingLLM. Vuelve a subir el archivo original para reemplazarlo por completo."
                                className="font-semibold text-amber-700 dark:text-amber-400"
                              >
                                TXT antiguo · Resubir original
                              </span>
                            ) : isTemp ? (
                              doc.anythingLLMDocPath && !doc.anythingLLMSyncError ? (
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  En workspace (temporal{doc.anythingLLMPinned ? ' · fijado' : ''})
                                </span>
                              ) : doc.anythingLLMSyncError ? (
                                <span
                                  title={doc.anythingLLMSyncError}
                                  className="font-semibold text-amber-700 dark:text-amber-400"
                                >
                                  Pendiente de adherir
                                </span>
                              ) : (
                                <span className="text-slate-500 dark:text-slate-400">
                                  Se adherirá al consultar
                                </span>
                              )
                            ) : doc.anythingLLMSyncedAt && !doc.anythingLLMSyncError ? (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                Sincronizado{doc.anythingLLMPinned ? ' · fijado' : ''}
                              </span>
                            ) : doc.anythingLLMSyncError ? (
                              <span
                                title={doc.anythingLLMSyncError}
                                className="font-semibold text-red-700 dark:text-red-400"
                              >
                                Pendiente ({doc.anythingLLMSyncError.slice(0, 36)}
                                {doc.anythingLLMSyncError.length > 36 ? '...' : ''})
                              </span>
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400">No enviado</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {confirmDeleteDocId === doc.id ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDocId(null)}
                                  className="rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteDocument(doc.id)}
                                  className="rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                                >
                                  Confirmar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDocId(doc.id)}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Eliminar
                              </button>
                            )}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'workspaces' && (
          <WorkspaceManager
            workspaces={workspaces}
            onCreate={async (data) => {
              await api.createAdminWorkspace(data);
              await refreshData();
            }}
            onDelete={async (id) => {
              await api.deleteAdminWorkspace(id);
              await refreshData();
            }}
          />
        )}

        {activeTab === 'assign' && (
          <DocumentAssigner
            documents={documents}
            workspaces={workspaces}
            onAssign={async (workspaceId, documentIds) => {
              const res = await api.assignDocumentsToWorkspace(workspaceId, documentIds);
              await refreshData();
              return res.sync;
            }}
          />
        )}

        {activeTab === 'users' && <UserManagement users={users} workspaces={workspaces} />}

        {activeTab === 'audit' && (
          <div className="space-y-4 rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-[#002E6D] dark:text-white">
                  Registro de auditoría y exportación
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Últimos eventos administrativos y descarga del historial de consultas.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport('csv')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#0F62AC] px-3 py-1.5 text-xs font-bold text-[#0F62AC] hover:bg-[#0F62AC]/5 disabled:opacity-50 dark:border-[#3C8CDC] dark:text-[#69D4FF]"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exporting === 'csv' ? 'Exportando...' : 'Exportar CSV'}
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport('json')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F62AC] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#002E6D] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exporting === 'json' ? 'Exportando...' : 'Exportar JSON'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-[#D8E0EA] dark:border-slate-800">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead className="bg-[#F5F7FA] font-bold uppercase tracking-wide text-[#002E6D] dark:bg-slate-900 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Administrador</th>
                    <th className="px-4 py-3">Acción</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E0EA] dark:divide-slate-800">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-400">
                        {new Date(log.createdAt).toLocaleString('es-CO')}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#002E6D] dark:text-slate-200">
                        {log.adminEmail ?? 'Sistema'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] font-semibold">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                        {log.ipAddress ?? '-'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                        {Object.keys(log.metadata ?? {}).length > 0
                          ? JSON.stringify(log.metadata)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-[#0665AD] text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-5 sm:flex-row sm:items-center">
          <EsapLogo inverted showVigilada size="sm" />
          <p className="text-xs text-white/85">
            Panel de administración documental · Consulta Documental ESAP
          </p>
        </div>
      </footer>
    </div>
  );
}