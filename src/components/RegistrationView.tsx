import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Moon,
  Sun,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Info,
  Zap,
  BookOpen,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import {
  DOCUMENT_TYPE_OPTIONS,
  registrationFormSchema,
  type RegistrationFormValues,
} from '../schemas/registration';
import { api } from '../services/api';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { EsapLogo } from './EsapLogo';
import type { ConversationItem, UserProfile } from '../types';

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

const MODALIDADES = [
  'Contratación directa',
  'Mínima cuantía',
  'Selección abreviada de menor cuantía',
  'Licitación pública',
  'Etapa de planeación',
  'Etapa de ejecución',
  'Liquidación del contrato',
] as const;

const QUE_NECESITAS = [
  'Requisitos',
  'Documentos exigidos',
  'Plazos',
  'Pasos a seguir',
  'Responsabilidades de la entidad',
] as const;

const FORMATO_RESPUESTA = [
  'Lista de pasos',
  'Cuadro comparativo',
  'Resumen por puntos clave',
] as const;

function buildPreparedQuestion(
  modalidad: string,
  necesidad: string,
  formato: string,
  pedirNorma: boolean,
): string {
  const m = modalidad.toLowerCase();
  const nMap: Record<string, string> = {
    Requisitos: `¿cuáles son los requisitos aplicables en un proceso de ${m}?`,
    'Documentos exigidos': `¿qué documentos se exigen en un proceso de ${m}?`,
    Plazos: `¿cuáles son los plazos establecidos para un proceso de ${m}?`,
    'Pasos a seguir': `¿cuáles son los pasos a seguir en un proceso de ${m}?`,
    'Responsabilidades de la entidad': `¿cuáles son las responsabilidades de la entidad en un proceso de ${m}?`,
  };
  const fMap: Record<string, string> = {
    'Lista de pasos': 'Preséntalo en una lista de pasos',
    'Cuadro comparativo': 'Preséntalo en un cuadro comparativo',
    'Resumen por puntos clave': 'Preséntalo en un resumen por puntos clave',
  };

  const base = `Según el libro, ${nMap[necesidad] ?? `¿qué se debe tener en cuenta en ${m}?`}`;
  const fmt = fMap[formato] ?? 'Preséntalo de forma clara';
  const norma = pedirNorma ? ' e indica el artículo o la norma que lo sustenta.' : '.';
  return `${base} ${fmt}${norma}`;
}

export function RegistrationView({
  darkMode,
  onToggleTheme,
  onSuccess,
  onOpenAdmin,
}: RegistrationViewProps) {
  // Constructor "Prepara tu pregunta" integrado dentro del mismo formulario
  const [modalidad, setModalidad] = useState<string>('Mínima cuantía');
  const [necesidad, setNecesidad] = useState<string>('Documentos exigidos');
  const [formato, setFormato] = useState<string>('Resumen por puntos clave');
  const [pedirNorma, setPedirNorma] = useState<boolean>(true);
  const [customEdited, setCustomEdited] = useState<boolean>(false);
  const [questionText, setQuestionText] = useState<string>(() =>
    buildPreparedQuestion('Mínima cuantía', 'Documentos exigidos', 'Resumen por puntos clave', true),
  );
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  // Estado del registro obligatorio Ley 1581
  const [policyOpen, setPolicyOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [entitySuggestions, setEntitySuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const generatedQuestion = useMemo(
    () => buildPreparedQuestion(modalidad, necesidad, formato, pedirNorma),
    [modalidad, necesidad, formato, pedirNorma],
  );

  useEffect(() => {
    if (!customEdited) {
      setQuestionText(generatedQuestion);
    }
  }, [generatedQuestion, customEdited]);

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
        .catch(() => {});
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [entityQuery]);

  const handleCopyQuestion = async () => {
    try {
      await navigator.clipboard.writeText(questionText.trim());
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // ignorar si el portapapeles no está disponible
    }
  };

  const onSubmit = async (values: RegistrationFormValues) => {
    setSubmitError(null);
    try {
      const prepared = questionText.trim();
      if (prepared) {
        await navigator.clipboard.writeText(prepared).catch(() => {});
      }
      const data = await api.registerUser(values);
      onSuccess(data.user, data.conversation, data.reused, prepared || undefined);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'No fue posible completar el registro.',
      );
    }
  };

  const focusFirstField = () => {
    document.getElementById('fullName')?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      {/* Encabezado institucional sobre azul oscuro ESAP */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1F3A]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-6">
          <EsapLogo inverted showVigilada derivedName="Asistencia Técnica" size="sm" />

          <nav className="hidden items-center gap-7 text-sm font-medium text-white/80 md:flex">
            <a
              href="#registro-chat"
              className="border-b-2 border-[#33D182] pb-0.5 text-white transition-colors whitespace-nowrap shrink-0"
            >
              Registro y consulta
            </a>
            <a
              href="#como-funciona"
              className="transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              Cómo funciona
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-xs font-semibold text-white/80 transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              Administración
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="rounded-md p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Sección principal: Hero + Formulario único unificado */}
      <section
        id="registro-chat"
        className="relative flex-1 overflow-hidden bg-gradient-to-br from-[#07182E] via-[#0B2545] to-[#002E6D] text-white"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full border-[28px] border-[#33D182]/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 right-12 h-80 w-80 rounded-full bg-[#0F62AC]/25 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-6 py-10 lg:grid-cols-12 lg:items-center lg:py-12">
          {/* Columna izquierda informativa */}
          <div className="space-y-6 lg:col-span-5">
            <p className="inline-block rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white/90">
              Asistencia técnica territorial · ESAP
            </p>

            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
              Resuelve tus dudas de{' '}
              <span className="text-[#33D182]">contratación estatal</span>
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-slate-200/90">
              Regístrate con tus datos institucionales y prepara tu consulta en un solo paso. El
              asistente responde únicamente con el libro de Contratación Estatal de la ESAP y los
              documentos cargados, mostrando la cita exacta de cada respuesta.
            </p>

            <ul className="space-y-3 text-sm text-slate-100/95">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#33D182]" />
                <span>Herramienta de la ESAP para la gestión pública territorial</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#33D182]" />
                <span>Cada respuesta trae la cita verificable de la fuente</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#33D182]" />
                <span>Funciona en el computador y en el celular</span>
              </li>
            </ul>

            <button
              type="button"
              onClick={focusFirstField}
              className="inline-flex items-center gap-2 rounded-full border border-white/40 px-4 py-2 text-xs font-semibold text-white/95 transition-colors hover:border-white hover:bg-white/10"
            >
              Completar registro para ingresar
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Columna derecha: FORMULARIO ÚNICO (Datos Ley 1581 + Prepara tu pregunta) */}
          <div className="relative lg:col-span-7">
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="relative rounded-2xl bg-white p-6 text-[#333333] shadow-2xl sm:p-7 dark:bg-[#0F2038] dark:text-slate-100"
            >
              <span className="absolute -top-3.5 right-6 inline-flex items-center gap-1 rounded-full bg-[#33D182] px-3.5 py-1 text-xs font-extrabold text-[#07241A] shadow-sm">
                <Zap className="h-3.5 w-3.5" />
                En un solo paso
              </span>

              <h2 className="text-xl font-extrabold tracking-tight text-[#002E6D] sm:text-2xl dark:text-white">
                Regístrate y prepara tu pregunta
              </h2>
              <p className="mt-1 text-xs text-[#808080] dark:text-slate-400">
                Todos los campos de identificación son obligatorios. Si tu documento ya está
                registrado, se reutilizará tu perfil.
              </p>

              {/* Bloque 1: Identificación del funcionario */}
              <div className="mt-5 space-y-3.5">
                <p className="text-[11px] font-bold tracking-wide text-[#0F62AC] uppercase dark:text-[#69D4FF]">
                  Paso 1 · Tus datos institucionales
                </p>

                <div>
                  <label htmlFor="fullName" className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200">
                    Nombre completo
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    autoComplete="name"
                    placeholder="Ej. María Fernanda Gómez"
                    {...register('fullName')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  {errors.fullName && (
                    <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                      {errors.fullName.message}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="documentType" className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200">
                      Tipo de documento
                    </label>
                    <select
                      id="documentType"
                      {...register('documentType')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="documentNumber" className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200">
                      Número de documento
                    </label>
                    <input
                      id="documentNumber"
                      type="text"
                      placeholder="Sin puntos ni espacios"
                      {...register('documentNumber')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#333333] placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    {errors.documentNumber ? (
                      <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                        {errors.documentNumber.message}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-[#808080] dark:text-slate-400">{docHint}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="relative">
                    <label htmlFor="entity" className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200">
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
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    {showSuggestions && entitySuggestions.length > 0 && (
                      <ul
                        role="listbox"
                        className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900"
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
                              className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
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
                    <label htmlFor="position" className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200">
                      Cargo
                    </label>
                    <input
                      id="position"
                      type="text"
                      autoComplete="organization-title"
                      placeholder="Ej. Profesional Universitario"
                      {...register('position')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    {errors.position && (
                      <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
                        {errors.position.message}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="my-5 h-px bg-[#D8E0EA] dark:bg-slate-800" aria-hidden="true" />

              {/* Bloque 2: Prepara tu pregunta (misma vista unificada) */}
              <div className="space-y-3.5">
                <p className="text-[11px] font-bold tracking-wide text-[#0F62AC] uppercase dark:text-[#69D4FF]">
                  Paso 2 · Prepara tu pregunta inicial
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prep-modalidad"
                      className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200"
                    >
                      1. Modalidad o etapa
                    </label>
                    <select
                      id="prep-modalidad"
                      value={modalidad}
                      onChange={(e) => {
                        setCustomEdited(false);
                        setModalidad(e.target.value);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {MODALIDADES.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prep-necesidad"
                      className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200"
                    >
                      2. Qué necesitas saber
                    </label>
                    <select
                      id="prep-necesidad"
                      value={necesidad}
                      onChange={(e) => {
                        setCustomEdited(false);
                        setNecesidad(e.target.value);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {QUE_NECESITAS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prep-formato"
                      className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200"
                    >
                      3. Cómo quieres la respuesta
                    </label>
                    <select
                      id="prep-formato"
                      value={formato}
                      onChange={(e) => {
                        setCustomEdited(false);
                        setFormato(e.target.value);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#333333] focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {FORMATO_RESPUESTA.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end pb-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#333333] dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={pedirNorma}
                        onChange={(e) => {
                          setCustomEdited(false);
                          setPedirNorma(e.target.checked);
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
                      />
                      Pedir el artículo o la norma
                    </label>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="prep-question"
                    className="mb-1 block text-xs font-bold text-[#002E6D] dark:text-slate-200"
                  >
                    Tu pregunta (puedes editarla)
                  </label>
                  <textarea
                    id="prep-question"
                    rows={2}
                    value={questionText}
                    onChange={(e) => {
                      setCustomEdited(true);
                      setQuestionText(e.target.value);
                    }}
                    className="w-full resize-none rounded-lg border border-slate-200 bg-[#F5F7FA] px-3 py-2 text-sm leading-relaxed text-[#333333] focus:border-[#0F62AC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Consentimiento Ley 1581 de 2012 */}
              <div className="mt-4">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#333333] dark:text-slate-300">
                  <input
                    type="checkbox"
                    {...register('consentAccepted')}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F62AC] focus:ring-[#0F62AC]"
                  />
                  <span>
                    Acepto la autorización de tratamiento de datos personales conforme a la Ley
                    1581 de 2012.{' '}
                    <button
                      type="button"
                      onClick={() => setPolicyOpen(true)}
                      className="font-semibold text-[#0F62AC] underline underline-offset-2 hover:text-[#002E6D] dark:text-[#69D4FF] dark:hover:text-blue-200"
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

              {submitError && (
                <div
                  role="alert"
                  className="mt-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {submitError}
                </div>
              )}

              {/* Acciones unificadas */}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <button
                  type="button"
                  onClick={handleCopyQuestion}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#0F62AC]/35 bg-white px-4 py-2.5 text-sm font-bold text-[#002E6D] transition-colors hover:bg-[#F5F7FA] sm:col-span-4 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-4 w-4 text-[#16A34A]" />
                      Copiada
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-[#0F62AC] dark:text-[#69D4FF]" />
                      Copiar
                    </>
                  )}
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#33D182] px-4 py-2.5 text-sm font-extrabold text-[#07241A] transition-colors hover:bg-[#27BD73] disabled:opacity-60 sm:col-span-8"
                >
                  {isSubmitting ? 'Validando registro...' : 'Registrarme e ingresar al chat'}
                  <ExternalLink className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-[#808080] dark:text-slate-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]" />
                <span>
                  Al ingresar, tu pregunta se precarga automáticamente en el chat documental junto
                  con tus fuentes y referencias bibliográficas.
                </span>
              </p>
            </form>
          </div>
        </div>
      </section>

      {/* Sección: Cómo funciona */}
      <section id="como-funciona" className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-7 max-w-2xl">
          <h2 className="text-2xl font-extrabold tracking-tight text-[#002E6D] dark:text-white">
            Cómo funciona el asistente documental
          </h2>
          <p className="mt-1 text-sm text-[#808080] dark:text-slate-400">
            Tres pasos claros para consultar fuentes oficiales sin inventar información.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
            <BookOpen className="h-5 w-5 text-[#0F62AC] dark:text-[#69D4FF]" />
            <h3 className="mt-3 text-base font-bold text-[#002E6D] dark:text-white">
              1. Selecciona tus fuentes
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#333333]/80 dark:text-slate-300">
              Activa o desactiva los archivos PDF y referencias bibliográficas desde el panel
              izquierdo antes de preguntar.
            </p>
          </div>
          <div className="rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
            <FileText className="h-5 w-5 text-[#0F62AC] dark:text-[#69D4FF]" />
            <h3 className="mt-3 text-base font-bold text-[#002E6D] dark:text-white">
              2. Envía tu consulta
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#333333]/80 dark:text-slate-300">
              Tu pregunta preparada aparece lista en el chat para que la ajustes o la envíes con
              un clic.
            </p>
          </div>
          <div className="rounded-lg border border-[#D8E0EA] bg-white p-6 dark:border-slate-800 dark:bg-[#0F2038]">
            <ShieldCheck className="h-5 w-5 text-[#0F62AC] dark:text-[#69D4FF]" />
            <h3 className="mt-3 text-base font-bold text-[#002E6D] dark:text-white">
              3. Verifica cada cita
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#333333]/80 dark:text-slate-300">
              Pulsa cualquier número de cita [1] para leer el fragmento literal y la referencia
              bibliográfica en la columna derecha.
            </p>
          </div>
        </div>
      </section>

      {/* Cinta institucional oficial ESAP */}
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
