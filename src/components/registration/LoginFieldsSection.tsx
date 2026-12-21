import type { MutableRefObject } from 'react';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import type { LoginFormValues } from '../../schemas/registration';
import { FORM_INPUT_CLASS } from './questionBuilderConfig';

interface LoginFieldsSectionProps {
  register: UseFormRegister<LoginFormValues>;
  errors: FieldErrors<LoginFormValues>;
  emailInputRef: MutableRefObject<HTMLInputElement | null>;
}

export function LoginFieldsSection({
  register,
  errors,
  emailInputRef,
}: LoginFieldsSectionProps) {
  const emailField = register('email');

  return (
    <div id="datos-funcionario" className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F62AC] dark:text-[#69D4FF]">
          2. Inicia sesión con tu registro
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Si ya te registraste una vez, ingresa exactamente los tres datos con los que creaste tu
          perfil para retomar tus conversaciones.
        </p>
      </div>

      <div>
        <label htmlFor="login-email" className="mb-1 block text-xs font-semibold">
          Correo electrónico *
        </label>
        <input
          id="login-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="Ej. nombre@alcaldia.gov.co"
          {...emailField}
          ref={(el) => {
            emailField.ref(el);
            emailInputRef.current = el;
          }}
          className={FORM_INPUT_CLASS}
        />
        {errors.email && (
          <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
            {errors.email.message}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="login-phone" className="mb-1 block text-xs font-semibold">
            Teléfono celular *
          </label>
          <input
            id="login-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="Ej. 3001234567"
            {...register('phone')}
            className={`${FORM_INPUT_CLASS} font-mono tabular-nums placeholder:font-sans`}
          />
          {errors.phone && (
            <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
              {errors.phone.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-documentNumber" className="mb-1 block text-xs font-semibold">
            Número de documento *
          </label>
          <input
            id="login-documentNumber"
            type="text"
            autoComplete="off"
            placeholder="Sin puntos ni espacios"
            {...register('documentNumber')}
            className={`${FORM_INPUT_CLASS} font-mono tabular-nums placeholder:font-sans`}
          />
          {errors.documentNumber && (
            <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
              {errors.documentNumber.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
