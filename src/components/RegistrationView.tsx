"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Moon,
  Sun,
  CheckCircle2,
  ClipboardList,
  Gavel,
  HardHat,
  Landmark,
  FilePenLine,
  UserCheck,
  MessageSquareText,
  FileCheck2,
  Copy,
  Check,
  LifeBuoy,
  Info,
  X,
  ArrowDown,
} from 'lucide-react';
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
  onSuccess: (
    user: UserProfile,
    conversation: ConversationItem,
    reused: boolean,
    preparedPrompt?: string,
  ) => void;
  onOpenAdmin: () => void;
}

const TEMA_OPTIONS = [
  { value: 'la contratación directa', label: 'Contratación directa' },
  { value: 'un proceso de mínima cuantía', label: 'Mínima cuantía' },
  {
    value: 'la selección abreviada de menor cuantía',
    label: 'Selección abreviada de menor cuantía',
  },
  { value: 'la licitación pública', label: 'Licitación pública' },
  { value: 'la etapa de planeación', label: 'Etapa de planeación' },
  { value: 'la etapa de ejecución del contrato', label: 'Etapa de ejecución' },
  { value: 'la liquidación del contrato', label: 'Liquidación del contrato' },
];

const NECESITO_OPTIONS = [
  { value: 'cuáles son los requisitos para', label: 'Requisitos' },
  { value: 'qué documentos se exigen en', label: 'Documentos exigidos' },
  { value: 'cuáles son los plazos de', label: 'Plazos' },
  { value: 'cuáles son los pasos clave de', label: 'Pasos a seguir' },
  {
    value: 'qué responsabilidades tiene la entidad en',
    label: 'Responsabilidades de la entidad',
  },
];

const FORMATO_OPTIONS = [
  { value: 'una lista de pasos', label: 'Lista de pasos' },
  { value: 'un cuadro comparativo', label: 'Cuadro comparativo' },
  { value: 'un resumen por puntos clave', label: 'Resumen por puntos clave' },
];

function buildPreparedQuestion(
  tema: string,
  necesito: string,
  formato: string,
  incluirNorma: boolean,
): string {
  const base = `Según el libro, ¿${necesito} ${tema}? Preséntalo en ${formato}`;
  return incluirNorma ? `${base} e indica el artículo o la norma que lo sustenta.` : `${base}.`;
}

export function RegistrationView({
  darkMode,
  onToggleTheme,
  onSuccess,
  onOpenAdmin,
}: RegistrationViewProps) {
  const [policyOpen, setPolicyOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [entitySuggestions, setEntitySuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [workspaces, setWorkspaces] = useState<PublicWorkspace[]>([]);

  // Opciones del constructor de preguntas (parte 1 del formulario unificado)
  const [selTema, setSelTema] = useState(TEMA_OPTIONS[0].value);
  const [selNecesito, setSelNecesito] = useState(NECESITO_OPTIONS[0].value);
  const [selFormato, setSelFormato] = useState(FORMATO_OPTIONS[0].value);
  const [chkNorma, setChkNorma] = useState(true);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const nameInputRef = useRef<HTMLInputElement | null>(null);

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
      email: '',
      phone: '',
      entity: '',
      position: '',
      workspaceId: '',
      preparedQuestion: buildPreparedQuestion(
        TEMA_OPTIONS[0].value,
        NECESITO_OPTIONS[0].value,
        FORMATO_OPTIONS[0].value,
        true,
      ),
      consentAccepted: false,
    },
  });

  const selectedDocType = watch('documentType');
  const entityQuery = watch('entity');
  const preparedQuestion = watch('preparedQuestion') ?? '';
  const docHint =
    DOCUMENT_TYPE_OPTIONS.find((o) => o.value === selectedDocType)?.hint ?? '';

  // Actualizar la pregunta automáticamente cuando cambian las opciones del constructor
  const handleBuilderChange = (next: {
    tema?: string;
    necesito?: string;
    formato?: string;
    norma?: boolean;
  }) => {
    const t = next.tema ?? selTema;
    const n = next.necesito ?? selNecesito;
    const f = next.formato ?? selFormato;
    const r = next.norma ?? chkNorma;
    setSelTema(t);
    setSelNecesito(n);
    setSelFormato(f);
    setChkNorma(r);
    setValue('preparedQuestion', buildPreparedQuestion(t, n, f, r), {
      shouldDirty: true,
    });
    setCopyStatus('idle');
  };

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

  const handleCopyQuestion = async () => {
    const text = preparedQuestion.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2800);
    } catch {
      setCopyStatus('error');
    }
  };

  const scrollToRegistrationFields = () => {
    const el = document.getElementById('datos-funcionario');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => nameInputRef.current?.focus(), 350);
  };

  const onSubmit = async (values: RegistrationFormValues) => {
    setSubmitError(null);
    const { preparedQuestion: promptToCarry, ...registrationPayload } = values;
    try {
      const data = await api.registerUser(registrationPayload);
      onSuccess(data.user, data.conversation, data.reused, promptToCarry?.trim() || undefined);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'No fue posible completar el registro.',
      );
    }
  };

  const fullNameField = register('fullName');

  const inputClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />

      {/* Encabezado institucional */}
      <header className="sticky top-0 z-30 border-b border-[#D8E0EA] bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0F2038]/95">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-6">
          <EsapLogo
            showVigilada
            derivedName="Consulta del libro de Contratación Estatal"
            size="md"
          />
          <nav
            aria-label="Menú principal"
            className="flex items-center gap-4 lg:gap-6"
          >
            <a
              href="#prepara"
              className="hidden text-sm font-semibold text-[#333333] transition-colors hover:text-[#0F62AC] md:inline whitespace-nowrap dark:text-slate-200 dark:hover:text-[#69D4FF]"
            >
              Prepara tu pregunta
            </a>
            <a
              href="#como-funciona"
              className="hidden text-sm font-semibold text-[#333333] transition-colors hover:text-[#0F62AC] md:inline whitespace-nowrap dark:text-slate-200 dark:hover:text-[#69D4FF]"
            >
              Cómo funciona
            </a>
            <a
              href="#para-quien"
              className="hidden text-sm font-semibold text-[#333333] transition-colors hover:text-[#0F62AC] md:inline whitespace-nowrap dark:text-slate-200 dark:hover:text-[#69D4FF]"
            >
              Para quién es
            </a>
            <a
              href="#ayuda"
              className="hidden text-sm font-semibold text-[#333333] transition-colors hover:text-[#0F62AC] md:inline whitespace-nowrap dark:text-slate-200 dark:hover:text-[#69D4FF]"
            >
              Ayuda
            </a>
            <span
              className="hidden h-5 w-px bg-[#D8E0EA] md:inline-block dark:bg-slate-700"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={onOpenAdmin}
              className="whitespace-nowrap shrink-0 text-sm font-bold text-[#0F62AC] transition-colors hover:text-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] dark:text-[#69D4FF] dark:hover:text-white"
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

      <main className="flex-1">
        {/* 1. Hero con el formulario UNIFICADO (constructor de pregunta + registro) */}
        <section
          id="prepara"
          className="relative bg-gradient-to-br from-[#002E6D] via-[#0F62AC] to-[#0665AD] py-12 text-white lg:py-16 dark:from-[#061529] dark:via-[#0A274D] dark:to-[#0F3562]"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-12 lg:items-start lg:gap-12">
            {/* Columna izquierda: Presentación institucional */}
            <div className="space-y-6 lg:col-span-5 lg:sticky lg:top-28">
              <p className="inline-block border-l-2 border-[#69D4FF] pl-3 text-xs font-bold uppercase tracking-wider text-sky-100">
                Asistencia técnica territorial · ESAP
              </p>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.65rem]">
                Resuelve tus dudas de{' '}
                <span className="text-[#9EE0FF]">contratación estatal</span>
              </h1>

              <p className="text-base leading-relaxed text-sky-50/95 sm:text-lg">
                Un asistente con inteligencia artificial que responde con base en el libro de
                Contratación Estatal de la ESAP y los documentos oficiales, mostrándote la cita
                exacta de cada respuesta.
              </p>

              <ul className="space-y-3 pt-2 text-sm text-white/95">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9EE0FF]" aria-hidden="true" />
                  <span>Herramienta de la ESAP para la gestión pública territorial</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9EE0FF]" aria-hidden="true" />
                  <span>Cada respuesta trae la cita verificable de la fuente</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9EE0FF]" aria-hidden="true" />
                  <span>Funciona en el computador y en el celular</span>
                </li>
              </ul>

              <div className="pt-2">
                <p className="mb-2.5 text-sm text-sky-100">¿Ya sabes qué preguntar?</p>
                <button
                  type="button"
                  onClick={scrollToRegistrationFields}
                  className="inline-flex items-center gap-2 rounded-md border border-white/70 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white hover:text-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Ir directo al registro e ingresar
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Columna derecha: FORMULARIO UNIFICADO (Prepara tu pregunta + Registro) */}
            <div className="lg:col-span-7">
              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="overflow-hidden rounded-lg border border-white/20 bg-white text-[#333333] shadow-xl dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-100"
              >
                <div className="border-b border-[#D8E0EA] bg-[#F5F7FA] px-6 py-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-[#002E6D] dark:text-white">
                      Prepara tu pregunta y regístrate
                    </h2>
                    <span className="rounded bg-[#0F62AC]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#0F62AC] dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]">
                      1 solo paso
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Ajusta tu consulta (opcional) y completa tus datos para ingresar al chat con la
                    pregunta lista.
                  </p>
                </div>

                <div className="space-y-6 p-6">
                  {/* Bloque A: Constructor de pregunta */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F62AC] dark:text-[#69D4FF]">
                        1. Prepara tu pregunta
                      </h3>
                      <button
                        type="button"
                        onClick={handleCopyQuestion}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F62AC] hover:text-[#002E6D] dark:text-[#69D4FF] dark:hover:text-white"
                      >
                        {copyStatus === 'copied' ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Copiada
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copiar pregunta
                          </>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="sel-tema" className="mb-1 block text-xs font-semibold">
                          Modalidad o etapa
                        </label>
                        <select
                          id="sel-tema"
                          value={selTema}
                          onChange={(e) => handleBuilderChange({ tema: e.target.value })}
                          className={inputClass}
                        >
                          {TEMA_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="sel-necesito" className="mb-1 block text-xs font-semibold">
                          Qué necesitas saber
                        </label>
                        <select
                          id="sel-necesito"
                          value={selNecesito}
                          onChange={(e) => handleBuilderChange({ necesito: e.target.value })}
                          className={inputClass}
                        >
                          {NECESITO_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="sel-formato" className="mb-1 block text-xs font-semibold">
                          Cómo quieres la respuesta
                        </label>
                        <select
                          id="sel-formato"
                          value={selFormato}
                          onChange={(e) => handleBuilderChange({ formato: e.target.value })}
                          className={inputClass}
                        >
                          {FORMATO_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-end pb-1.5">
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#333333] dark:text-slate-200">
                          <input
                            id="chk-norma"
                            type="checkbox"
                            checked={chkNorma}
                            onChange={(e) => handleBuilderChange({ norma: e.target.checked })}
                            className="h-4 w-4 rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
                          />
                          <span>Pedir el artículo o la norma</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="preparedQuestion" className="mb-1 block text-xs font-semibold">
                        Tu pregunta (puedes editarla antes de ingresar)
                      </label>
                      <textarea
                        id="preparedQuestion"
                        rows={3}
                        {...register('preparedQuestion')}
                        className={`${inputClass} resize-y leading-relaxed`}
                      />
                    </div>
                    {copyStatus === 'error' && (
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        No se pudo copiar automáticamente. Selecciona el texto y cópialo.
                      </p>
                    )}
                  </div>

                  <hr className="border-[#D8E0EA] dark:border-slate-800" />

                  {/* Bloque B: Datos de registro del funcionario */}
                  <div id="datos-funcionario" className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F62AC] dark:text-[#69D4FF]">
                      2. Datos del funcionario
                    </h3>

                    <div>
                      <label htmlFor="fullName" className="mb-1 block text-xs font-semibold">
                        Nombre completo *
                      </label>
                      <input
                        id="fullName"
                        type="text"
                        autoComplete="name"
                        placeholder="Ej. María Fernanda Gómez"
                        {...fullNameField}
                        ref={(el) => {
                          fullNameField.ref(el);
                          nameInputRef.current = el;
                        }}
                        className={inputClass}
                      />
                      {errors.fullName && (
                        <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                          {errors.fullName.message}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="documentType" className="mb-1 block text-xs font-semibold">
                          Tipo de documento *
                        </label>
                        <select
                          id="documentType"
                          {...register('documentType')}
                          className={inputClass}
                        >
                          {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="documentNumber" className="mb-1 block text-xs font-semibold">
                          Número de documento *
                        </label>
                        <input
                          id="documentNumber"
                          type="text"
                          placeholder="Sin puntos ni espacios"
                          {...register('documentNumber')}
                          className={`${inputClass} font-mono tabular-nums placeholder:font-sans`}
                        />
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {docHint}
                        </p>
                        {errors.documentNumber && (
                          <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                            {errors.documentNumber.message}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* NUEVOS CAMPOS: Correo electrónico y número de celular */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="email" className="mb-1 block text-xs font-semibold">
                          Correo electrónico *
                        </label>
                        <input
                          id="email"
                          type="email"
                          autoComplete="email"
                          placeholder="Ej. nombre@alcaldia.gov.co"
                          {...register('email')}
                          className={inputClass}
                        />
                        {errors.email && (
                          <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                            {errors.email.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="phone" className="mb-1 block text-xs font-semibold">
                          Número de teléfono celular *
                        </label>
                        <input
                          id="phone"
                          type="tel"
                          autoComplete="tel"
                          placeholder="Ej. 3001234567"
                          {...register('phone')}
                          className={`${inputClass} font-mono tabular-nums placeholder:font-sans`}
                        />
                        {errors.phone && (
                          <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                            {errors.phone.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="relative">
                        <label htmlFor="entity" className="mb-1 block text-xs font-semibold">
                          Entidad *
                        </label>
                        <input
                          id="entity"
                          type="text"
                          autoComplete="organization"
                          placeholder="Ej. Alcaldía de Medellín"
                          {...register('entity')}
                          onFocus={() => setShowSuggestions(true)}
                          onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                          className={inputClass}
                        />
                        {showSuggestions && entitySuggestions.length > 0 && (
                          <ul
                            role="listbox"
                            className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-md dark:border-slate-700 dark:bg-slate-900"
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
                        <label htmlFor="position" className="mb-1 block text-xs font-semibold">
                          Cargo *
                        </label>
                        <input
                          id="position"
                          type="text"
                          autoComplete="organization-title"
                          placeholder="Ej. Profesional Universitario"
                          {...register('position')}
                          className={inputClass}
                        />
                        {errors.position && (
                          <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                            {errors.position.message}
                          </p>
                        )}
                      </div>
                    </div>

                    {workspaces.length > 0 && (
                      <div>
                        <label htmlFor="workspaceId" className="mb-1 block text-xs font-semibold">
                          Temática de consulta (opcional)
                        </label>
                        <select
                          id="workspaceId"
                          {...register('workspaceId')}
                          className={inputClass}
                        >
                          <option value="">Todas las fuentes disponibles...</option>
                          {workspaces.map((ws) => (
                            <option key={ws.id} value={ws.id}>
                              {ws.name} ({ws.documentCount} doc.)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          {...register('consentAccepted')}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
                        />
                        <span className="flex-1 leading-relaxed">
                          Acepto la autorización de tratamiento de datos personales conforme a la
                          Ley 1581 de 2012.{' '}
                          <button
                            type="button"
                            onClick={() => setPolicyOpen(true)}
                            className="font-bold text-[#0F62AC] underline underline-offset-2 hover:text-[#002E6D] dark:text-[#69D4FF] dark:hover:text-white"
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
                  </div>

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
                    className="w-full rounded-md bg-[#0F62AC] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] disabled:opacity-60"
                  >
                    {isSubmitting
                      ? 'Validando registro...'
                      : preparedQuestion.trim()
                        ? 'Registrarme e ingresar al chat con mi pregunta'
                        : 'Registrarme e ingresar al chat documental'}
                  </button>

                  <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" aria-hidden="true" />
                    <span>
                      Si tu documento ya está registrado, actualizaremos tus datos de contacto y
                      abriremos una nueva sesión de consulta con tu pregunta cargada.
                    </span>
                  </p>
                </div>
              </form>
            </div>
          </div>
        </section>

        {/* 2. Cómo funciona */}
        <section id="como-funciona" className="bg-white py-16 dark:bg-[#0A1628]">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-center text-2xl font-extrabold text-[#002E6D] sm:text-3xl dark:text-white">
              Cómo <span className="font-normal text-[#0F62AC] dark:text-[#69D4FF]">funciona</span>
            </h2>
            <p className="mt-2 text-center text-sm text-slate-600 sm:text-base dark:text-slate-400">
              Cuatro pasos, de la duda a la respuesta con su fuente.
            </p>

            <ol className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: FilePenLine,
                  title: '1. Prepara',
                  text: 'Arma tu pregunta con la modalidad o la etapa del proceso.',
                },
                {
                  icon: UserCheck,
                  title: '2. Regístrate',
                  text: 'Completa tus datos institucionales, correo y celular en el mismo formulario.',
                },
                {
                  icon: MessageSquareText,
                  title: '3. Envía y consulta',
                  text: 'Ingresa al chat con tu pregunta lista para obtener respuesta al instante.',
                },
                {
                  icon: FileCheck2,
                  title: '4. Verifica',
                  text: 'Haz clic en los números de la respuesta para ver la cita exacta.',
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <li
                    key={step.title}
                    className="rounded-lg border border-[#D8E0EA] bg-[#F5F7FA] p-6 text-center dark:border-slate-800 dark:bg-[#0F2038]"
                  >
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-[#0F62AC]/10 text-[#0F62AC] dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-bold text-[#002E6D] dark:text-white">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {step.text}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* 3. ¿Para quién es? */}
        <section id="para-quien" className="bg-[#F5F7FA] py-16 dark:bg-[#0F2038]/50">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-center text-2xl font-extrabold text-[#002E6D] sm:text-3xl dark:text-white">
              ¿Para quién{' '}
              <span className="font-normal text-[#0F62AC] dark:text-[#69D4FF]">es?</span>
            </h2>
            <p className="mt-2 text-center text-sm text-slate-600 sm:text-base dark:text-slate-400">
              Para servidores públicos de municipios, en especial de 4.ª y 5.ª categoría.
            </p>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
              {[
                {
                  icon: ClipboardList,
                  title: 'Equipos de contratación',
                  text: 'Para revisar requisitos, plazos y documentos de cada modalidad.',
                },
                {
                  icon: Gavel,
                  title: 'Oficinas jurídicas',
                  text: 'Para ubicar rápido la norma que sustenta una decisión.',
                },
                {
                  icon: HardHat,
                  title: 'Supervisores de contratos',
                  text: 'Para resolver dudas de ejecución y liquidación.',
                },
                {
                  icon: Landmark,
                  title: 'Secretarías y despachos',
                  text: 'Para orientar la planeación de los procesos de la entidad.',
                },
              ].map((profile) => {
                const Icon = profile.icon;
                return (
                  <div
                    key={profile.title}
                    className="flex items-start gap-4 rounded-lg border border-[#D8E0EA] bg-white p-5 dark:border-slate-800 dark:bg-[#0F2038]"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#0F62AC]/10 text-[#0F62AC] dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#002E6D] dark:text-white">
                        {profile.title}
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        {profile.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. ¿Necesitas ayuda? y aviso importante */}
        <section id="ayuda" className="bg-white py-16 dark:bg-[#0A1628]">
          <div className="mx-auto max-w-6xl space-y-8 px-6">
            <div className="flex flex-col items-start justify-between gap-6 rounded-lg border border-[#0F62AC]/25 bg-[#002E6D] p-8 text-white md:flex-row md:items-center dark:border-slate-700 dark:bg-[#0F2038]">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#9EE0FF]">
                  <LifeBuoy className="h-7 w-7" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-2xl font-extrabold text-white">¿Necesitas ayuda?</h2>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-sky-100">
                    Si el asistente no carga, tienes dudas sobre cómo preparar tu pregunta o cómo
                    adjuntar documentos adicionales, aquí te guiamos paso a paso.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="shrink-0 rounded-md bg-white px-5 py-2.5 text-sm font-bold text-[#002E6D] transition-colors hover:bg-[#9EE0FF]"
              >
                Ir a la ayuda
              </button>
            </div>

            <div className="mx-auto max-w-3xl rounded-lg border-l-4 border-[#0F62AC] bg-[#F5F7FA] px-5 py-4 text-sm text-[#333333] dark:border-[#3C8CDC] dark:bg-[#0F2038] dark:text-slate-200">
              <strong>Es orientación, no concepto jurídico.</strong> Antes de decidir, verifica la
              respuesta con tu oficina jurídica o de contratación y con la norma vigente.
            </div>
          </div>
        </section>
      </main>

      {/* Pie institucional */}
      <footer className="bg-[#0665AD] text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-6 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
            <EsapLogo inverted showVigilada size="sm" />
            <span className="text-xs text-white/90">
              Escuela Superior de Administración Pública (ESAP)
            </span>
          </div>
          <div className="flex items-center gap-4">
            <p className="hidden text-xs text-white/80 lg:block">
              Ley 1581 de 2012 · Protección de datos personales
            </p>
            <button
              type="button"
              onClick={() => setCreditsOpen(true)}
              className="rounded-md border border-white/60 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white hover:text-[#0665AD]"
            >
              Créditos
            </button>
          </div>
        </div>
      </footer>

      <PrivacyPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />

      {/* Modal de Ayuda */}
      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-ayuda"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#D8E0EA] bg-white p-6 text-[#333333] shadow-xl dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-100">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="titulo-ayuda" className="text-lg font-extrabold text-[#002E6D] dark:text-white">
                Guía rápida de uso
              </h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Cerrar ayuda"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              <li>
                <strong>1. Prepara tu consulta:</strong> elige la modalidad o etapa, qué necesitas
                saber y el formato deseado. Puedes editar libremente el texto antes de entrar.
              </li>
              <li>
                <strong>2. Regístrate una sola vez:</strong> ingresa tu nombre, documento, correo
                electrónico, celular, entidad y cargo. Si vuelves a ingresar con el mismo documento,
                se reutiliza tu perfil.
              </li>
              <li>
                <strong>3. Adjunta documentos si lo necesitas:</strong> dentro del chat puedes
                cargar PDF, Word, Excel, PowerPoint u otros archivos para análisis completo en el
                workspace.
              </li>
              <li>
                <strong>4. Verifica cada cita:</strong> haz clic en los números junto a cada
                afirmación para abrir el extracto y validar la norma vigente.
              </li>
            </ol>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-bold text-white hover:bg-[#002E6D]"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Créditos */}
      {creditsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-creditos"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-lg border border-[#D8E0EA] bg-white p-6 text-[#333333] shadow-xl dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-100">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                id="titulo-creditos"
                className="text-lg font-extrabold text-[#002E6D] dark:text-white"
              >
                Créditos - Atribución
              </h2>
              <button
                type="button"
                onClick={() => setCreditsOpen(false)}
                aria-label="Cerrar créditos"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <p>Algunos de los elementos dispuestos en esta página fueron tomados de:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href="https://fonts.google.com/icons"
                    className="font-semibold text-[#0F62AC] underline hover:text-[#002E6D] dark:text-[#69D4FF]"
                  >
                    Material Design Icons
                  </a>{' '}
                  y Lucide Icons
                </li>
                <li>
                  Fotografía de referencia original:{' '}
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href="https://unsplash.com/es/fotos/vZJdYl5JVXY"
                    className="font-semibold text-[#0F62AC] underline hover:text-[#002E6D] dark:text-[#69D4FF]"
                  >
                    Kaitlyn Baker en Unsplash
                  </a>
                </li>
              </ul>
              <p className="pt-2 text-xs text-slate-500 dark:text-slate-400">
                Escuela Superior de Administración Pública (ESAP) · Asistencia técnica territorial.
              </p>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setCreditsOpen(false)}
                className="rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-bold text-white hover:bg-[#002E6D]"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}