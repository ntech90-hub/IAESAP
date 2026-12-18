"use client";

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  LayoutDashboard, 
  Users, 
  FileText, 
  Settings, 
  AlertCircle, 
  Loader2 
} from 'lucide-react';

import UserManagement from './admin/UserManagement';
import WorkspaceManager from './admin/WorkspaceManager';
import DocumentAssigner from './admin/DocumentAssigner';
import { api } from '../services/api';
import { EsapLogo } from './EsapLogo';
import type { ConversationItem, UserProfile } from '../types';

interface RegistrationViewProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onSuccess: (user: UserProfile, conversation: ConversationItem, reused: boolean) => void;
  onOpenAdmin: () => void;
}

export function AdminView({
  darkMode,
  onToggleTheme,
  onSuccess,
  onOpenAdmin,
}: RegistrationViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [users, setUsers] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);

  useEffect(() => {
    const fetchAdminData = async () => {
      try {
        setLoading(true);
        const [usersRes, docsRes, wsRes] = await Promise.all([
          api.getAdminUsers(),
          api.getAdminDocuments(),
          api.getAdminWorkspaces(),
        ]);
        setUsers(usersRes.users || []);
        setDocuments(docsRes.documents || []);
        setWorkspaces(wsRes.workspaces || []);
      } catch (err) {
        setError('Error cargando datos de administración.');
      } finally {
        setLoading(false);
      }
    };

    fetchAdminData();
  }, []);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-gray-50">
        <Loader2 className="animate-spin text-blue-600" size={48} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-red-50">
        <div className="text-center">
          <AlertCircle className="mx-auto text-red-600 mb-4" size={48} />
          <h2 className="text-xl font-bold text-red-800">{error}</h2>
          <button 
            onClick={() => window.location.reload()}
            className="mt-4 bg-red-600 text-white px-4 py-2 rounded-md"
          >
            Reintentar
          </button>
        </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
          <LayoutDashboard className="text-blue-600" />
          Panel de Administración
        </h1>
        <p className="text-gray-600">Gestión centralizada de usuarios, documentos y workspaces.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="space-y-4">
          <div className="flex items-center gap-2 mb-4">
            <Users className="text-blue-600" />
            <h2 className="text-xl font-semibold">Gestión de Usuarios</h2>
          </div>
          <UserManagement 
            users={users} 
            onToggleStatus={async (id) => {
              console.log('Toggling user:', id);
            }} 
          />
        </section>

        <div className="space-y-8">
          <section className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <Settings className="text-blue-600" />
              <h2 className="text-xl font-semibold">Configuración de Workspaces</h2>
            </div>
            <WorkspaceManager 
              workspaces={workspaces} 
              onCreate={async (data) => {
                console.log('Creating workspace:', data);
              }}
              onDelete={async (id) => {
                console.log('Deleting workspace:', id);
              }}
            />
          </section>

          <section className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="text-blue-600" />
              <h2 className="text-xl font-semibold">Asignación de Documentos</h2>
            </div>
            <DocumentAssigner 
              documents={documents} 
              workspaces={workspaces} 
              onAssign={async (wsId, docs) => {
                console.log(`Assigning ${docs.length} docs to ${wsId}`);
              }}
            />
          </section>
        </div>
      </div>
    </div>
  );
}