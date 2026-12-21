import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  FileText,
  HardDrive,
  Link2,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { EsapFooter } from './ui/EsapFooter';
import { StatusBanner } from './ui/StatusBanner';
import { AdminLoginView } from './admin/AdminLoginView';
import { AdminHeader } from './admin/AdminHeader';
import { DocumentsTab } from './admin/DocumentsTab';
import { AuditTab } from './admin/AuditTab';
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

export function AdminView({ darkMode, onToggleTheme, onBack }: AdminViewProps) {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('documents');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [documents, setDocuments] = useState<AdminDocument[]>([]);
  const [workspaces, setWorkspaces] = useState<AdminWorkspace[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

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
      <AdminLoginView
        darkMode={darkMode}
        email={email}
        password={password}
        loginError={loginError}
        loggingIn={loggingIn}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onSubmit={(e) => void handleLogin(e)}
        onToggleTheme={onToggleTheme}
        onBack={onBack}
      />
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof FileText }> = [
    { id: 'documents', label: `Documentos (${documents.length})`, icon: FileText },
    { id: 'workspaces', label: `Workspaces (${workspaces.length})`, icon: HardDrive },
    { id: 'assign', label: 'Asignación', icon: Link2 },
    { id: 'users', label: `Funcionarios (${users.length})`, icon: Users },
    { id: 'audit', label: `Auditoría (${auditLogs.length})`, icon: ShieldCheck },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />
      <AdminHeader
        admin={admin}
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
        onBack={onBack}
        onLogout={() => void handleLogout()}
      />

      <main className="mx-auto w-full flex-1 max-w-6xl space-y-5 px-4 py-6 sm:space-y-6 sm:px-6 sm:py-8">
        <div className="flex flex-col gap-3 border-b border-[#D8E0EA] sm:flex-row sm:items-center sm:justify-between sm:gap-4 dark:border-slate-800">
          <nav
            className="-mb-px flex gap-1 overflow-x-auto pb-px"
            aria-label="Secciones de administración"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors sm:gap-2 sm:px-4 sm:py-3 sm:text-sm ${
                    active
                      ? 'border-[#0F62AC] text-[#0F62AC] dark:border-[#3C8CDC] dark:text-[#69D4FF]'
                      : 'border-transparent text-slate-600 hover:text-[#002E6D] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => void refreshData()}
            disabled={loadingData}
            className="mb-2 inline-flex shrink-0 self-end items-center gap-1.5 rounded-md border border-[#D8E0EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#002E6D] hover:bg-slate-50 disabled:opacity-50 sm:self-auto dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {banner && (
          <StatusBanner
            kind={banner.kind}
            text={banner.text}
            onDismiss={() => setBanner(null)}
          />
        )}

        {activeTab === 'documents' && (
          <DocumentsTab
            documents={documents}
            workspaces={workspaces}
            uploadName={uploadName}
            uploadWorkspaceIds={uploadWorkspaceIds}
            uploading={uploading}
            importingCsv={importingCsv}
            syncing={syncing}
            confirmDeleteDocId={confirmDeleteDocId}
            fileInputRef={fileInputRef}
            csvInputRef={csvInputRef}
            onUploadNameChange={setUploadName}
            onToggleWorkspaceId={(workspaceId, checked) =>
              setUploadWorkspaceIds((current) =>
                checked
                  ? [...current, workspaceId]
                  : current.filter((id) => id !== workspaceId),
              )
            }
            onUploadDocument={(file) => void handleUploadDocument(file)}
            onImportCsv={(file) => void handleImportCsv(file)}
            onSyncAll={() => void handleSyncAll()}
            onRequestDelete={setConfirmDeleteDocId}
            onConfirmDelete={(id) => void handleDeleteDocument(id)}
          />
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
          <AuditTab
            logs={auditLogs}
            exporting={exporting}
            onExport={(format) => void handleExport(format)}
          />
        )}
      </main>

      <EsapFooter subtitle="Panel de administración documental · Consulta Documental ESAP" />
    </div>
  );
}