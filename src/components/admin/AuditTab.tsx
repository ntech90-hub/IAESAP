import { Download } from 'lucide-react';
import type { AuditLogItem } from '../../types';

interface AuditTabProps {
  logs: AuditLogItem[];
  exporting: 'csv' | 'json' | null;
  onExport: (format: 'csv' | 'json') => void;
}

export function AuditTab({ logs, exporting, onExport }: AuditTabProps) {
  return (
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
            onClick={() => onExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#0F62AC] px-3 py-1.5 text-xs font-bold text-[#0F62AC] hover:bg-[#0F62AC]/5 disabled:opacity-50 dark:border-[#3C8CDC] dark:text-[#69D4FF]"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting === 'csv' ? 'Exportando...' : 'Exportar CSV'}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => onExport('json')}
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
            {logs.map((log) => (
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
  );
}
