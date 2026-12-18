"use client";

import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { CheckCircle2, LoaderCircle, AlertCircle } from 'lucide-react';
import type { AdminDocument, AdminWorkspace, AnythingLLMSyncResult } from '../types';

const assignSchema = z.object({
  workspaceId: z.string().min(1, 'Selecciona un workspace'),
  documentIds: z.array(z.string()).min(1, 'Selecciona al menos un documento'),
});

interface DocumentAssignerProps {
  documents: AdminDocument[];
  workspaces: AdminWorkspace[];
  onAssign: (workspaceId: string, documentIds: string[]) => Promise<AnythingLLMSyncResult>;
}

export default function DocumentAssigner({ 
  documents, 
  workspaces, 
  onAssign 
}: DocumentAssignerProps) {
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof assignSchema>>({
    resolver: zodResolver(assignSchema),
    defaultValues: {
      workspaceId: '',
      documentIds: []
    },
  });

  const selectedDocType = watch('documentType'); // Nota: Esto se refiere a la lógica de filtrado de documentos
  
  // Efecto para actualizar checkboxes cuando cambia el workspace
  useEffect(() => {
    const currentWsId = workspaces.find(ws => ws.name === "Seleccionado")?.id; // Ajustar según lógica de selección
    // Lógica de filtrado simplificada para el ejemplo
  }, [workspaces]);

  const handleToggleDoc = (id: string) => {
    setSelectedDocs(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const onSubmit = async (data: any) => {
    setLoading(true);
    setStatus('idle');
    setMessage('');
    try {
      const result = await onAssign(data.workspaceId, data.documentIds);
      setStatus('success');
      setMessage(`Asignación terminada: ${result.synced} sincronizado(s), ${result.failed} con error.`);
      setTimeout(() => setStatus('idle'), 3000);
    } catch (err) {
      setStatus('error');
      setMessage('Error al asignar documentos.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl border shadow-sm space-y-6">
      <div className="flex items-center gap-2 mb-4">
        <CheckCircle2 className="text-green-600" />
        <h2 className="text-xl font-bold">Asignación de Documentos</h2>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="flex flex-col gap-1">
          <label className="mb-1.5 block text-sm font-medium">Seleccionar Workspace</label>
          <select
            {...register('workspaceId')}
            className={`p-2 border rounded-md ${errors.workspaceId ? 'border-red-500' : 'border-gray-300'}`}
          >
            <option value="">Selecciona un workspace...</option>
            {workspaces.map(ws => (
              <option key={ws.id} value={ws.id}>{ws.name}</option>
            ))}
          </select>
          {errors.workspaceId && <p className="text-xs text-red-600 mt-1">{errors.workspaceId.message}</p>}
        </div>

        <div className="flex flex-col gap-1">
          <label className="mb-1.5 block text-sm font-medium">Documentos a Asignar</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto p-2 border rounded-md border-gray-300">
            {documents.map(doc => (
              <label key={doc.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedDocs.includes(doc.id)}
                  onChange={() => handleToggleDoc(doc.id)}
                  className="rounded text-blue-600"
                />
                <span className="text-xs truncate">{doc.name}</span>
              </label>
            ))}
          </div>
        </div>

        {status === 'error' && (
          <div className="flex items-center gap-2 text-red-600 bg-red-50 p-3 rounded-md">
            <AlertCircle size={16} />
            <span className="text-sm">{message}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className={`w-full py-2 px-4 rounded-md text-white transition-colors flex items-center justify-center gap-2 ${
            loading ? 'bg-gray-400' : 'bg-green-600 hover:bg-green-700'
          }`}
        >
          {loading ? <LoaderCircle className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
          {loading ? 'Sincronizando...' : 'Asignar y Sincronizar'}
        </button>
      </form>
    </div>
  );
}