"use client";

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Info } from 'lucide-react';
import {
  registrationFormSchema,
  type RegistrationFormValues,
} from '../schemas/registration';
import { api } from '../services/api';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { EsapFooter } from './ui/EsapFooter';
import { StatusBanner } from './ui/StatusBanner';
import { LandingHeader } from './registration/LandingHeader';
import { HeroIntro } from './registration/HeroIntro';
import { QuestionBuilderSection } from './registration/QuestionBuilderSection';
import { RegistrationFieldsSection } from './registration/RegistrationFieldsSection';
import { LandingSections } from './registration/LandingSections';
import { CreditsModal, HelpModal } from './registration/LandingModals';
import {
  FORMATO_OPTIONS,
  NECESITO_OPTIONS,
  TEMA_OPTIONS,
  buildPreparedQuestion,
} from './registration/questionBuilderConfig';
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
  const [workspaces, setWorkspaces] = useState<PublicWorkspace[]>([]);

  const [selTema, setSelTema] = useState<string>(TEMA_OPTIONS[0].value);
  const [selNecesito, setSelNecesito] = useState<string>(NECESITO_OPTIONS[0].value);
  const [selFormato, setSelFormato] = useState<string>(FORMATO_OPTIONS[0].value);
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
      onSuccess(
        data.user,
        data.conversation,
        data.reused,
        promptToCarry?.trim() || undefined,
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'No fue posible completar el registro.',
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />

      <LandingHeader
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
        onOpenAdmin={onOpenAdmin}
      />

      <main className="flex-1">
        <section
          id="prepara"
          className="relative bg-gradient-to-br from-[#002E6D] via-[#0F62AC] to-[#0665AD] py-12 text-white lg:py-16 dark:from-[#061529] dark:via-[#0A274D] dark:to-[#0F3562]"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-12 lg:items-start lg:gap-12">
            <HeroIntro onJumpToForm={scrollToRegistrationFields} />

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
                  <QuestionBuilderSection
                    tema={selTema}
                    necesito={selNecesito}
                    formato={selFormato}
                    incluirNorma={chkNorma}
                    copyStatus={copyStatus}
                    textareaProps={register('preparedQuestion')}
                    onChange={handleBuilderChange}
                    onCopy={handleCopyQuestion}
                  />

                  <hr className="border-[#D8E0EA] dark:border-slate-800" />

                  <RegistrationFieldsSection
                    register={register}
                    setValue={setValue}
                    errors={errors}
                    selectedDocType={selectedDocType}
                    entityQuery={entityQuery}
                    workspaces={workspaces}
                    nameInputRef={nameInputRef}
                    onOpenPolicy={() => setPolicyOpen(true)}
                  />

                  {submitError && <StatusBanner kind="error" text={submitError} />}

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
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]"
                      aria-hidden="true"
                    />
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

        <LandingSections onOpenHelp={() => setHelpOpen(true)} />
      </main>

      <EsapFooter
        subtitle="Escuela Superior de Administración Pública (ESAP)"
        rightContent={
          <>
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
          </>
        }
      />

      <PrivacyPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <CreditsModal open={creditsOpen} onClose={() => setCreditsOpen(false)} />
    </div>
  );
}