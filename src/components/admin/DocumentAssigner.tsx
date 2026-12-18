import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, LoaderCircle, AlertCircle, Link2 } from 'lucide-react';
import type { AdminDocument, AdminWorkspace, AnythingLLMSyncResult } from '../../types';

const assignSchema = z.object({
  workspaceId: z.string().min(1, 'Selecciona un workspace.'),
  documentIds: z.array(z.string()).min(1, 'Selecciona al menos un documento.'),
});

type AssignFormValues = z.infer<typeof assignSchema>;

interface DocumentAssignerProps {
  documents: AdminDocument[];
  workspaces: AdminWorkspace[];
  onAssign: (workspaceId: string, documentIds: string[]) => Promise<AnythingLLMSyncResult>;
}

export default function DocumentAssigner({
  documents,
  workspaces,
  onAssign,
}: DocumentAssignerProps) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [syncErrors, setSyncErrors] = useState<AnythingLLMSyncResult['errors']>([]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<AssignFormValues>({
    resolver: zodResolver(assignSchema),
    defaultValues: {
      workspaceId: '',
      documentIds: [],
    },
  });

  const selectedWorkspaceId = watch('workspaceId');
  const selectedDocIds = watch('documentIds');

  const readyDocs = documents.filter(
    (doc) => doc.status === 'ready' && doc.scope !== 'temporary',
  );
  const workspaceMap = new Map(workspaces.map((ws) => [ws.id, ws.name]));

  // Al cambiar de workspace, limpiar selección de documentos asignados a otro workspace
  useEffect(() => {
    const filtered = selectedDocIds.filter((id) => {
      const doc = readyDocs.find((d) => d.id === id);
      return doc && (!doc.workspaceId || doc.workspaceId === selectedWorkspaceId);
    });
    if (filtered.length !== selectedDocIds.length) {
      setValue('documentIds', filtered, { shouldValidate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWorkspaceId]);

  const handleToggleDoc = (id: string) => {
    const next = selectedDocIds.includes(id)
      ? selectedDocIds.filter((item) => item !== id)
      : [...selectedDocIds, id];
    setValue('documentIds', next, { shouldValidate: true });
  };

  const assignableDocs = readyDocs.filter(
    (doc) => !doc.workspaceId || doc.workspaceId === selectedWorkspaceId,
  );

  const handleSelectAllAssignable = () => {
    if (assignableDocs.length === 0) return;
    const allSelected = assignableDocs.every((d) => selectedDocIds.includes(d.id));
    setValue(
      'documentIds',
      allSelected ? [] : assignableDocs.map((d) => d.id),
      { shouldValidate: true },
    );
  };

  const onSubmit = async (data: AssignFormValues) => {
    setLoading(true);
    setStatus('idle');
    setMessage('');
    setSyncErrors([]);
    try {
      const result = await onAssign(data.workspaceId, data.documentIds);
      setStatus(result.failed > 0 ? 'error' : 'success');
      setMessage(
        `Asignación completada: ${result.synced} sincronizado(s)${
          result.failed > 0 ? `, ${result.failed} con error en AnythingLLM` : ''
        }.`,
      );
      setSyncErrors(result.errors ?? []);
      setValue('documentIds', [], { shouldValidate: false });
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Error al asignar los documentos.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
      <div className="flex items-start gap-3">
        <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
        <div>
          <h2 className="text-lg font-bold text-[#002E6D] dark:text-white">
            Asignación de documentos a workspace
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Selecciona un workspace y los documentos indexados localmente para asignarlos y sincronizarlos con AnythingLLM.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="space-y-1.5">
          <label
            htmlFor="assign-workspace-select"
            className="block text-sm font-semibold text-[#002E6D] dark:text-slate-200"
          >
            Workspace de destino
          </label>
          <select
            id="assign-workspace-select"
            {...register('workspaceId')}
            className={`w-full rounded-md border bg-white px-3.5 py-2.5 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:bg-slate-950 dark:text-slate-100 ${
              errors.workspaceId ? 'border-red-500' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <option value="">Selecciona un workspace...</option>
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.slug})
              </option>
            ))}
          </select>
          {errors.workspaceId && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              {errors.workspaceId.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#002E6D] dark:text-slate-200">
              Documentos indexados ({readyDocs.length})
            </span>
            {selectedWorkspaceId && assignableDocs.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAllAssignable}
                className="text-xs font-semibold text-[#0F62AC] hover:underline dark:text-[#69D4FF]"
              >
                {assignableDocs.every((d) => selectedDocIds.includes(d.id))
                  ? 'Desmarcar disponibles'
                  : 'Seleccionar disponibles'}
              </button>
            )}
          </div>

          {readyDocs.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#CCCCCC] p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No hay documentos listos para asignar. Carga e indexa primero archivos en la pestaña Documentos.
            </div>
          ) : (
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto rounded-md border border-[#D8E0EA] bg-[#F5F7FA]/60 p-3 sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-950/60">
              {readyDocs.map((doc) => {
                const assignedOther =
                  Boolean(doc.workspaceId) &&
                  Boolean(selectedWorkspaceId) &&
                  doc.workspaceId !== selectedWorkspaceId;
                const assignedOtherName = doc.workspaceId
                  ? workspaceMap.get(doc.workspaceId) ?? 'otro workspace'
                  : null;
                const isAssignedHere =
                  Boolean(selectedWorkspaceId) && doc.workspaceId === selectedWorkspaceId;
                const checked = selectedDocIds.includes(doc.id);

                return (
                  <label
                    key={doc.id}
                    className={`flex items-start gap-2.5 rounded-md border p-2.5 text-left transition-colors ${
                      assignedOther
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-60 dark:border-slate-800 dark:bg-slate-900/40'
                        : checked
                          ? 'cursor-pointer border-[#0F62AC] bg-[#0F62AC]/5 dark:border-[#3C8CDC] dark:bg-[#0F62AC]/20'
                          : 'cursor-pointer border-[#D8E0EA] bg-white hover:border-[#0F62AC]/50 dark:border-slate-800 dark:bg-[#0F2038]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={assignedOther}
                      onChange={() => handleToggleDoc(doc.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-[#002E6D] dark:text-slate-100">
                        {doc.name}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {isAssignedHere
                          ? 'Ya asignado a este workspace'
                          : assignedOtherName
                            ? `En: ${assignedOtherName}`
                            : `${doc.chunkCount} fragmentos · sin asignar`}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {errors.documentIds && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              {errors.documentIds.message}
            </p>
          )}
        </div>

        {status === 'success' && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {status === 'error' && (
          <div
            role="alert"
            className="space-y-1.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
            {syncErrors.length > 0 && (
              <ul className="list-disc pl-6 text-xs">
                {syncErrors.slice(0, 5).map((item) => (
                  <li key={item.documentId}>
                    <strong>{item.name}:</strong> {item.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || workspaces.length === 0 || readyDocs.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] disabled:opacity-50"
        >
          {loading ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          {loading ? 'Asignando y sincronizando...' : 'Asignar y sincronizar con AnythingLLM'}
        </button>
      </form>
    </div>
  );
}