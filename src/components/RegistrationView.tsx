"use client";

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Info, LogIn, UserPlus } from 'lucide-react';
import {
  loginFormSchema,
  registrationFormSchema,
  type LoginFormValues,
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
import { LoginFieldsSection } from './registration/LoginFieldsSection';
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

type AuthMode = 'register' | 'login';

export function RegistrationView({
  darkMode,
  onToggleTheme,
  onSuccess,
  onOpenAdmin,
}: RegistrationViewProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    api.hasSavedRegistration() ? 'login' : 'register',
  );
  const [policyOpen, setPolicyOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<PublicWorkspace[]>([]);

  useEffect(() => {
    let active = true;
    void api.loadSavedRegistration().then((hasSaved) => {
      if (active && hasSaved) {
        setAuthMode('login');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const [selTema, setSelTema] = useState<string>(TEMA_OPTIONS[0].value);
  const [selNecesito, setSelNecesito] = useState<string>(NECESITO_OPTIONS[0].value);
  const [selFormato, setSelFormato] = useState<string>(FORMATO_OPTIONS[0].value);
  const [chkNorma, setChkNorma] = useState(true);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const loginEmailInputRef = useRef<HTMLInputElement | null>(null);

  const initialQuestion = buildPreparedQuestion(
    TEMA_OPTIONS[0].value,
    NECESITO_OPTIONS[0].value,
    FORMATO_OPTIONS[0].value,
    true,
  );

  const registerForm = useForm<RegistrationFormValues>({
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
      preparedQuestion: initialQuestion,
      consentAccepted: false,
    },
  });

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      phone: '',
      documentNumber: '',
      preparedQuestion: initialQuestion,
    },
  });

  const selectedDocType = registerForm.watch('documentType');
  const entityQuery = registerForm.watch('entity');
  const preparedQuestion =
    authMode === 'register'
      ? (registerForm.watch('preparedQuestion') ?? '')
      : (loginForm.watch('preparedQuestion') ?? '');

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

  const syncPreparedQuestion = (nextText: string) => {
    registerForm.setValue('preparedQuestion', nextText, { shouldDirty: true });
    loginForm.setValue('preparedQuestion', nextText, { shouldDirty: true });
  };

  const switchAuthMode = (nextMode: AuthMode) => {
    if (nextMode === authMode) return;
    syncPreparedQuestion(preparedQuestion);
    setSubmitError(null);
    setAuthMode(nextMode);
  };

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
    syncPreparedQuestion(buildPreparedQuestion(t, n, f, r));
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

  const scrollToFormFields = () => {
    const el = document.getElementById('datos-funcionario');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      if (authMode === 'register') {
        nameInputRef.current?.focus();
      } else {
        loginEmailInputRef.current?.focus();
      }
    }, 350);
  };

  const onRegisterSubmit = async (values: RegistrationFormValues) => {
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

  const onLoginSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    const { preparedQuestion: promptToCarry, ...credentials } = values;
    try {
      const data = await api.loginUser(credentials);
      onSuccess(
        data.user,
        data.conversation,
        true,
        promptToCarry?.trim() || undefined,
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'No fue posible iniciar sesión.',
      );
    }
  };

  const isSubmitting =
    authMode === 'register'
      ? registerForm.formState.isSubmitting
      : loginForm.formState.isSubmitting;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F7FA] text-[#333333] dark:bg-[#0A1628] dark:text-slate-100">
      <div className="h-1 w-full bg-[#0F62AC]" aria-hidden="true" />

      <LandingHeader
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
        onOpenAdmin={onOpenAdmin}
      />

      <main className="flex-1">
        <section
          id="prepara"
          className="relative bg-gradient-to-br from-[#002E6D] via-[#0F62AC] to-[#0665AD] py-8 text-white sm:py-12 lg:py-16 dark:from-[#061529] dark:via-[#0A274D] dark:to-[#0F3562]"
        >
          <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-12">
            <HeroIntro onJumpToForm={scrollToFormFields} />

            <div className="lg:col-span-7">
              <form
                onSubmit={
                  authMode === 'register'
                    ? registerForm.handleSubmit(onRegisterSubmit)
                    : loginForm.handleSubmit(onLoginSubmit)
                }
                noValidate
                className="overflow-hidden rounded-lg border border-white/20 bg-white text-[#333333] shadow-xl dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-100"
              >
                <div className="border-b border-[#D8E0EA] bg-[#F5F7FA] px-4 py-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-[#002E6D] sm:text-lg dark:text-white">
                      {authMode === 'register'
                        ? 'Prepara tu pregunta y regístrate'
                        : 'Prepara tu pregunta e inicia sesión'}
                    </h2>
                    <span className="rounded bg-[#0F62AC]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#0F62AC] dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]">
                      1 solo paso
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {authMode === 'register'
                      ? 'Solo debes registrarte una vez. Luego podrás ingresar siempre con tu correo, celular y número de documento.'
                      : 'Ingresa con tu correo electrónico, teléfono celular y número de documento registrado.'}
                  </p>

                  <div
                    role="tablist"
                    aria-label="Modo de acceso"
                    className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'register'}
                      onClick={() => switchAuthMode('register')}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold transition-colors sm:text-sm ${
                        authMode === 'register'
                          ? 'bg-white text-[#002E6D] shadow-sm dark:bg-[#0F2038] dark:text-white'
                          : 'text-slate-600 hover:text-[#002E6D] dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Registrarme</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'login'}
                      onClick={() => switchAuthMode('login')}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold transition-colors sm:text-sm ${
                        authMode === 'login'
                          ? 'bg-white text-[#002E6D] shadow-sm dark:bg-[#0F2038] dark:text-white'
                          : 'text-slate-600 hover:text-[#002E6D] dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Iniciar sesión</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-6 p-4 sm:p-6">
                  <QuestionBuilderSection
                    tema={selTema}
                    necesito={selNecesito}
                    formato={selFormato}
                    incluirNorma={chkNorma}
                    copyStatus={copyStatus}
                    textareaProps={
                      authMode === 'register'
                        ? registerForm.register('preparedQuestion')
                        : loginForm.register('preparedQuestion')
                    }
                    onChange={handleBuilderChange}
                    onCopy={handleCopyQuestion}
                  />

                  <hr className="border-[#D8E0EA] dark:border-slate-800" />

                  {authMode === 'register' ? (
                    <RegistrationFieldsSection
                      register={registerForm.register}
                      setValue={registerForm.setValue}
                      errors={registerForm.formState.errors}
                      selectedDocType={selectedDocType}
                      entityQuery={entityQuery}
                      workspaces={workspaces}
                      nameInputRef={nameInputRef}
                      onOpenPolicy={() => setPolicyOpen(true)}
                    />
                  ) : (
                    <LoginFieldsSection
                      register={loginForm.register}
                      errors={loginForm.formState.errors}
                      emailInputRef={loginEmailInputRef}
                    />
                  )}

                  {submitError && <StatusBanner kind="error" text={submitError} />}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="min-h-[46px] w-full rounded-md bg-[#0F62AC] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] disabled:opacity-60"
                  >
                    {isSubmitting
                      ? authMode === 'register'
                        ? 'Guardando registro...'
                        : 'Verificando acceso...'
                      : authMode === 'register'
                        ? preparedQuestion.trim()
                          ? 'Guardar registro e ingresar al chat'
                          : 'Guardar registro e ingresar'
                        : preparedQuestion.trim()
                          ? 'Iniciar sesión e ir al chat con mi pregunta'
                          : 'Iniciar sesión en el chat'}
                  </button>

                  <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F62AC] dark:text-[#69D4FF]"
                      aria-hidden="true"
                    />
                    <span>
                      {authMode === 'register'
                        ? 'Tu registro queda guardado de forma segura. En próximas visitas solo necesitarás iniciar sesión con tu correo, celular y número de documento.'
                        : '¿Primera vez en la plataforma? Cambia a la pestaña «Registrarme» para crear tu acceso en un solo paso.'}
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