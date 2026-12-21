import { useState, useEffect, type MutableRefObject } from 'react';
import type { FieldErrors, UseFormRegister, UseFormSetValue } from 'react-hook-form';
import {
  DOCUMENT_TYPE_OPTIONS,
  type RegistrationFormValues,
} from '../../schemas/registration';
import { api } from '../../services/api';
import type { PublicWorkspace } from '../../types';
import { FORM_INPUT_CLASS } from './questionBuilderConfig';

interface RegistrationFieldsSectionProps {
  register: UseFormRegister<RegistrationFormValues>;
  setValue: UseFormSetValue<RegistrationFormValues>;
  errors: FieldErrors<RegistrationFormValues>;
  selectedDocType: RegistrationFormValues['documentType'];
  entityQuery: string;
  workspaces: PublicWorkspace[];
  nameInputRef: MutableRefObject<HTMLInputElement | null>;
  onOpenPolicy: () => void;
}

export function RegistrationFieldsSection({
  register,
  setValue,
  errors,
  selectedDocType,
  entityQuery,
  workspaces,
  nameInputRef,
  onOpenPolicy,
}: RegistrationFieldsSectionProps) {
  const [entitySuggestions, setEntitySuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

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

  const fullNameField = register('fullName');

  return (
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
          className={FORM_INPUT_CLASS}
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
          <select id="documentType" {...register('documentType')} className={FORM_INPUT_CLASS}>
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
            className={`${FORM_INPUT_CLASS} font-mono tabular-nums placeholder:font-sans`}
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{docHint}</p>
          {errors.documentNumber && (
            <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
              {errors.documentNumber.message}
            </p>
          )}
        </div>
      </div>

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
            className={FORM_INPUT_CLASS}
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
            className={`${FORM_INPUT_CLASS} font-mono tabular-nums placeholder:font-sans`}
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
            className={FORM_INPUT_CLASS}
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
            className={FORM_INPUT_CLASS}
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
          <select id="workspaceId" {...register('workspaceId')} className={FORM_INPUT_CLASS}>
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
            Acepto la autorización de tratamiento de datos personales conforme a la Ley 1581 de
            2012.{' '}
            <button
              type="button"
              onClick={onOpenPolicy}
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
  );
}
