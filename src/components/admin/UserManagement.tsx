import { useState, useMemo } from 'react';
import { Search, Users } from 'lucide-react';
import type { AdminWorkspace, UserProfile } from '../../types';

interface UserManagementProps {
  users: UserProfile[];
  workspaces: AdminWorkspace[];
}

export default function UserManagement({ users, workspaces }: UserManagementProps) {
  const [query, setQuery] = useState('');

  const workspaceMap = useMemo(
    () => new Map(workspaces.map((ws) => [ws.id, ws.name])),
    [workspaces],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.documentNumber.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        u.entity.toLowerCase().includes(q) ||
        u.position.toLowerCase().includes(q),
    );
  }, [users, query]);

  return (
    <div className="space-y-4 rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-[#0F62AC] dark:text-[#69D4FF]" />
          <div>
            <h2 className="text-lg font-bold text-[#002E6D] dark:text-white">
              Funcionarios registrados ({users.length})
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Registro auditable con constancia de aceptación Ley 1581 de 2012.
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, correo, celular o entidad..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#CCCCCC] p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {users.length === 0
            ? 'Todavía no hay funcionarios registrados.'
            : 'No se encontraron coincidencias para tu búsqueda.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#D8E0EA] dark:border-slate-800">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="bg-[#F5F7FA] text-xs font-bold uppercase tracking-wide text-[#002E6D] dark:bg-slate-900 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Funcionario</th>
                <th className="px-4 py-3">Documento</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">Entidad y cargo</th>
                <th className="px-4 py-3">Temática</th>
                <th className="px-4 py-3">Consentimiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8E0EA] dark:divide-slate-800">
              {filtered.map((user) => (
                <tr
                  key={user.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-900/40"
                >
                  <td className="px-4 py-3 font-semibold text-[#002E6D] dark:text-white">
                    {user.fullName}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                    {user.documentType} {user.documentNumber}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                    <div>{user.email || '—'}</div>
                    <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {user.phone || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                    <div className="font-medium">{user.entity}</div>
                    <div className="text-slate-500 dark:text-slate-400">{user.position}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {user.workspaceId
                      ? workspaceMap.get(user.workspaceId) ?? 'Workspace eliminado'
                      : 'General'}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-600 dark:text-slate-400">
                    <div>{new Date(user.consentAcceptedAt).toLocaleString('es-CO')}</div>
                    <div className="text-[11px] text-slate-400">
                      {user.consentVersion} · {user.consentIp}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
