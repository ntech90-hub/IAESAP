"use client";

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { PlusCircle, HardDrive, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';

const workspaceSchema = z.object({
  name: z.string().min(3, 'Nombre mínimo 3 caracteres').max(100),
  description: z.string().max(500).optional(),
});

interface WorkspaceManagerProps {
  workspaces: any[];
  onCreate: (data: any) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export default function WorkspaceManager({ 
  workspaces, 
  onCreate, 
  onDelete 
}: WorkspaceManagerProps) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm<z.infer<typeof workspaceSchema>>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: { name: '', description: '' }
  });

  const onSubmit = async (data: any) => {
    try {
      await onCreate(data);
      reset();
    } catch (err) {
      console.error('Error creating workspace:', err);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white p-6 rounded-xl border shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <HardDrive className="text-blue-600" />
          <h2 className="text-xl font-bold">Gestión de Workspaces</h2>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">Nombre del Workspace</label>
            <input
              {...register('name')}
              className={`p-2 border rounded-md ${errors.name ? 'border-red-500' : 'border-gray-300'}`}
              placeholder="Ej. Documentación Legal 2026"
            />
            {errors.name && <span className="text-red-500 text-xs">{errors.name.message}</span>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">Descripción</label>
            <input
              {...register('description')}
              className="p-2 border border-gray-300 rounded-md"
              placeholder="Breve descripción..."
            />
          </div>
          <button 
            type="submit" 
            className="md:col-span-2 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
          >
            <PlusCircle size={18} />
            Crear Workspace
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {workspaces.map((ws) => (
          <motion.div 
            key={ws.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white p-4 rounded-lg border shadow-sm relative group"
          >
            <h3 className="font-bold text-lg">{ws.name}</h3>
            <p className="text-gray-600 text-sm mb-4">{ws.description || 'Sin descripción'}</p>
            <button 
              onClick={() => onDelete(ws.id)}
              className="absolute top-2 right-2 text-red-500 hover:bg-red-50 p-1 rounded"
            >
              <Trash2 size={16} />
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}