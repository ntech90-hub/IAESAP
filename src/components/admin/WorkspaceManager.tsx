import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PlusCircle, HardDrive, Trash2, LoaderCircle, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { AdminWorkspace } from '../../types';

const workspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'El nombre debe tener al menos 3 caracteres.')
    .max(100, 'El nombre no puede superar 100 caracteres.'),
  description: z.string().trim().max(500, 'Máximo 500 caracteres.').optional(),
});

type WorkspaceFormValues = z.infer<typeof workspaceSchema>;

interface WorkspaceManagerProps {
  workspaces: AdminWorkspace[];
  onCreate: (data: { name: string; description?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export default function WorkspaceManager({
  workspaces,
  onCreate,
  onDelete,
}: WorkspaceManagerProps) {
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<WorkspaceFormValues>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: { name: '', description: '' },
  });

  const onSubmit = async (data: WorkspaceFormValues) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await onCreate({
        name: data.name.trim(),
        description: data.description?.trim() || undefined,
      });
      reset();
      setFeedback({ kind: 'success', text: `Workspace "${data.name.trim()}" creado correctamente.` });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No fue posible crear el workspace.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (ws: AdminWorkspace) => {
    setDeletingId(ws.id);
    setFeedback(null);
    try {
      await onDelete(ws.id);
      setConfirmDeleteId(null);
      setFeedback({ kind: 'success', text: `Workspace "${ws.name}" eliminado localmente.` });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No fue posible eliminar el workspace.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
        <div className="mb-4 flex items-start gap-3">
          <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
          <div>
            <h2 className="text-lg font-bold text-[#002E6D] dark:text-white">
              Crear nuevo workspace
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Crea el espacio de trabajo en AnythingLLM y regístralo en la plataforma para agrupar documentos.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="ws-name"
              className="block text-sm font-semibold text-[#002E6D] dark:text-slate-200"
            >
              Nombre del workspace
            </label>
            <input
              id="ws-name"
              {...register('name')}
              className={`w-full rounded-md border bg-white px-3.5 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:bg-slate-950 dark:text-slate-100 ${
                errors.name ? 'border-red-500' : 'border-slate-300 dark:border-slate-700'
              }`}
              placeholder="Ej. Contratación Estatal 2026"
            />
            {errors.name && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ws-description"
              className="block text-sm font-semibold text-[#002E6D] dark:text-slate-200"
            >
              Descripción (opcional)
            </label>
            <input
              id="ws-description"
              {...register('description')}
              className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              placeholder="Breve alcance temático del workspace..."
            />
            {errors.description && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                {errors.description.message}
              </p>
            )}
          </div>

          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`md:col-span-2 flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-sm ${
                feedback.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              {feedback.kind === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="md:col-span-2 inline-flex items-center justify-center gap-2 rounded-md bg-[#0F62AC] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] disabled:opacity-50"
          >
            {submitting ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <PlusCircle className="h-4 w-4" />
            )}
            {submitting ? 'Creando workspace...' : 'Crear workspace'}
          </button>
        </form>
      </section>

      {workspaces.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CCCCCC] bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-400">
          Aún no hay workspaces registrados. Crea uno arriba para comenzar a organizar documentos.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => (
            <article
              key={ws.id}
              className="flex flex-col justify-between rounded-lg border border-[#D8E0EA] bg-white p-5 dark:border-slate-800 dark:bg-[#0F2038]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-[#002E6D] dark:text-white">{ws.name}</h3>
                  <span className="shrink-0 rounded bg-[#0F62AC]/10 px-2 py-0.5 text-[11px] font-bold text-[#0F62AC] tabular-nums dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]">
                    {ws.documentCount} doc.
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  slug: {ws.slug}
                </p>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {ws.description || 'Sin descripción registrada.'}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                {confirmDeleteId === ws.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      disabled={deletingId === ws.id}
                      className="rounded px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ws)}
                      disabled={deletingId === ws.id}
                      className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {deletingId === ws.id && <LoaderCircle className="h-3 w-3 animate-spin" />}
                      Confirmar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(ws.id)}
                    className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}