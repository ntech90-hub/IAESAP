"use client";

import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Moon, Sun, ShieldCheck, BookOpen, FileText } from 'lucide-react';
import {
  DOCUMENT_TYPE_OPTIONS,
  registrationFormSchema,
  type RegistrationFormValues,
} from '../schemas/registration';
import { api } from '../services/api';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { EsapLogo } from './EsapLogo';
import type { ConversationItem, PublicWorkspace, UserProfile } from '../types';

interface RegistrationViewProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onSuccess: (user: UserProfile, conversation: ConversationItem, reused: boolean) => void;
  onOpenAdmin: () => void;
}

export function RegistrationView({
  darkMode,
  onToggleTheme,
  onSuccess,
  onOpenAdmin,
}: RegistrationViewProps) {
  const [policyOpen, setPolicyOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [entitySuggestions, setEntitySuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [workspaces, setWorkspaces] = useState<PublicWorkspace[]>([]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: {
      fullName: '',
      documentType: 'CC',
      documentNumber: '',
      entity: '',
      position: '',
      consentAccepted: false,
      workspaceId: '',
    },
  });

  const selectedDocType = watch('documentType');
  const entityQuery = watch('entity');
  const docHint =
    DOCUMENT_TYPE_OPTIONS.find((o) => o.value === selectedDocType)?.hint ?? '';

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      api
        .getEntities(entityQuery ?? '')
        .then((res) => {
          if (active) setEntitySuggestions(res.entities);
        })
        .catch(() => {
          // ignorar fallos silenciosos de sugerencia
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [entityQuery]);

  useEffect(() => {
    let active = true;
    api
      .getPublicWorkspaces()
      .then((res) => {
        if (active) setWorkspaces(res.workspaces ?? []);
      })
      .catch(() => {
        if (active) setWorkspaces([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (values: RegistrationFormValues) => {
    setSubmitError(null);
    try {
      const data = await api.registerUser(values);
      onSuccess(data.user, data.conversation, data.reused);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'No fue posible completar el registro.',
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />
      <header className="border-b border-[#D8E0EA] bg-white dark:border-slate-800 dark:bg-[#0F2038]">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-8 px-6">
          <EsapLogo showVigilada derivedName="Consulta Documental" size="md" />
          <nav className="flex items-center gap-6">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-sm font-semibold text-[#333333] transition-colors hover:text-[#0F62AC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] whitespace-nowrap shrink-0 dark:text-slate-200 dark:hover:text-white"
            >
              Panel administrativo
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="rounded-md p-2 text-[#333333] transition-colors hover:bg-slate-100 hover:text-[#0F62AC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto grid w-full flex-1 max-w-6xl gap-12 px-6 py-12 lg:grid-cols-12 lg:items-start lg:py-16">
        <section className="space-y-6 lg:col-span-5">
          <p className="text-xs font-bold tracking-wide text-[#0F62AC] dark:text-[#69D4FF]">
            Escuela Superior de Administración Pública · Colombia
          </p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-[#002E6D] sm:text-4xl dark:text-white">
            Consulta los documentos técnicos del proyecto con fuentes verificables
          </h1>
          <p className="text-base leading-relaxed text-[#333333]/85 dark:text-slate-300">
            Regístrate con tus datos institucionales para iniciar una conversación. El asistente
            responde exclusivamente con base en los archivos oficiales cargados por el administrador
            y cita el documento y la página correspondiente.
          </p>

          <div className="space-y-4 border-t border-[#CCCCCC]/70 pt-6 text-sm text-[#333333]/85 dark:border-slate-800 dark:text-slate-300">
            <div className="flex items-start gap-3">
              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
              <p>Respuestas claras en español, sin inventar información fuera de los documentos.</p>
            </div>
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
              <p>Cada respuesta incluye citas y extractos verificables de la fuente.</p>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
              <p>Registro auditado y tratamiento de datos conforme a la Ley 1581 de 2012.</p>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-[#D8E0EA] bg-white p-6 sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-[#0F2038]">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#002E6D] dark:text-white">Registro de funcionario</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Todos los campos son obligatorios. Si tu documento ya está registrado, se reutilizará
              tu perfil y se abrirá una nueva sesión de consulta.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
            <div>
              <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium">
                Nombre completo
              </label>
              <input
                id="fullName"
                type="text"
                autoComplete="name"
                placeholder="Ej. María Fernanda Gómez"
                {...register('fullName')}
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {errors.fullName && (
                <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                  {errors.fullName.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="documentType" className="mb-1.5 block text-sm font-medium">
                  Tipo de documento
                </label>
                <select
                  id="documentType"
                  {...register('documentType')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="documentNumber" className="mb-1.5 block text-sm font-medium">
                  Número de documento
                </label>
                <input
                  id="documentNumber"
                  type="text"
                  placeholder="Sin puntos ni espacios"
                  {...register('documentNumber')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{docHint}</p>
                {errors.documentNumber && (
                  <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                    {errors.documentNumber.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="relative">
                <label htmlFor="entity" className="mb-1.5 block text-sm font-medium">
                  Entidad
                </label>
                <input
                  id="entity"
                  type="text"
                  autoComplete="organization"
                  placeholder="Ej. Alcaldía de Medellín"
                  {...register('entity')}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {showSuggestions && entitySuggestions.length > 0 && (
                  <ul
                    role="listbox"
                    className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    {entitySuggestions.map((ent) => (
                      <li key={ent}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setValue('entity', ent, { shouldValidate: true });
                            setShowSuggestions(false);
                          }}
                          className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {ent}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {errors.entity && (
                  <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                    {errors.entity.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="position" className="mb-1.5 block text-sm font-medium">
                  Cargo
                </label>
                <input
                  id="position"
                  type="text"
                  autoComplete="organization-title"
                  placeholder="Ej. Profesional Universitario"
                  {...register('position')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {errors.position && (
                  <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                    {errors.position.message}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-1">
              <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  {...register('consentAccepted')}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-800 focus:ring-blue-700"
                />
                <span className="flex-1">
                  Acepto la autorización de tratamiento de datos personales conforme a la Ley 1581
                  de 2012.{' '}
                  <button
                    type="button"
                    onClick={() => setPolicyOpen(true)}
                    className="font-semibold text-[#0F62AC] underline underline-offset-2 hover:text-[#002E6D]"
                  >
                    Ver política de datos
                  </button>
                </span>
              </label>
              {errors.consentAccepted && (
                <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                  {errors.consentAccepted.message}
                </p>
              )}
            </div>

            {workspaces.length > 0 && (
              <div>
                <label htmlFor="workspaceId" className="mb-1.5 block text-sm font-medium">
                  Temática de consulta (opcional)
                </label>
                <select
                  id="workspaceId"
                  {...register('workspaceId')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Todas las fuentes disponibles...</option>
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name} ({ws.documentCount} doc.)
                    </option>
                  ))}
                </select>
                {errors.workspaceId && (
                  <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                    {errors.workspaceId.message}
                  </p>
                )}
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-md bg-[#0F62AC] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] disabled:opacity-60"
            >
              {isSubmitting ? 'Validando registro...' : 'Ingresar al chat documental'}
            </button>
          </form>
        </section>
      </main>

      <footer className="bg-[#0665AD] text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-6 sm:flex-row sm:items-center">
          <EsapLogo inverted showVigilada size="sm" />
          <p className="text-xs text-white/85">
            Institución de Educación Superior sujeta a inspección y vigilancia por el Ministerio de
            Educación Nacional · Ley 1581 de 2012
          </p>
        </div>
      </footer>

      <PrivacyPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
    </div>
  );
}