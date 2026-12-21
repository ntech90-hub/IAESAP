import { z } from 'zod';
import type { DocumentType } from '../types';

export const DOCUMENT_TYPE_OPTIONS: Array<{ value: DocumentType; label: string; hint: string }> = [
  { value: 'CC', label: 'CC — Cédula de Ciudadanía', hint: 'Solo números (5 a 12 dígitos)' },
  { value: 'CE', label: 'CE — Cédula de Extranjería', hint: 'Alfanumérico sin espacios (5 a 20 caracteres)' },
  { value: 'TI', label: 'TI — Tarjeta de Identidad', hint: 'Solo números (6 a 12 dígitos)' },
  { value: 'PA', label: 'PA — Pasaporte', hint: 'Alfanumérico sin espacios (5 a 20 caracteres)' },
  { value: 'PEP', label: 'PEP — Permiso Especial de Permanencia', hint: 'Solo números (5 a 15 dígitos)' },
  { value: 'PPT', label: 'PPT — Permiso por Protección Temporal', hint: 'Solo números (5 a 15 dígitos)' },
  { value: 'NIT', label: 'NIT — Identificación Tributaria', hint: 'Solo números, dígito opcional (ej. 800123456-7)' },
];

const NAME_REGEX = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]{3,150}$/;

function validateNumberByType(type: DocumentType, raw: string): boolean {
  const value = raw.trim();
  switch (type) {
    case 'CC':
      return /^\d{5,12}$/.test(value);
    case 'TI':
      return /^\d{6,12}$/.test(value);
    case 'NIT':
      return /^\d{7,12}(-\d)?$/.test(value);
    case 'PEP':
    case 'PPT':
      return /^\d{5,15}$/.test(value);
    case 'PA':
    case 'CE':
      return /^[A-Za-z0-9]{5,20}$/.test(value);
  }
}

const PHONE_ALLOWED_RE = /^\+?[\d\s()-]{10,20}$/;

function isValidMobilePhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!PHONE_ALLOWED_RE.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export const registrationFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(3, 'Ingresa al menos 3 caracteres.')
      .max(150, 'El nombre no puede superar 150 caracteres.')
      .regex(NAME_REGEX, 'Usa únicamente letras, tildes, ñ y espacios.'),
    documentType: z.enum(['CC', 'CE', 'TI', 'PA', 'PEP', 'PPT', 'NIT']),
    documentNumber: z.string().trim().min(5, 'El número es demasiado corto.').max(20),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Ingresa un correo electrónico válido.')
      .max(160, 'El correo no puede superar 160 caracteres.'),
    phone: z
      .string()
      .trim()
      .min(10, 'Ingresa un número de celular válido (ej. 3001234567).')
      .max(20, 'El número de celular es demasiado largo.')
      .refine(isValidMobilePhone, 'Ingresa un número de celular válido (mínimo 10 dígitos).'),
    entity: z.string().trim().min(2, 'Indica el nombre de la entidad.').max(200),
    position: z.string().trim().min(2, 'Indica tu cargo actual.').max(150),
    workspaceId: z.string().trim().max(120).optional(),
    preparedQuestion: z.string().trim().max(2000).optional(),
    consentAccepted: z.boolean().refine((val) => val === true, {
      message: 'Debes aceptar el tratamiento de datos personales para continuar.',
    }),
  })
  .superRefine((data, ctx) => {
    if (!validateNumberByType(data.documentType, data.documentNumber)) {
      const opt = DOCUMENT_TYPE_OPTIONS.find((o) => o.value === data.documentType);
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['documentNumber'],
        message: `Formato inválido para ${data.documentType}. ${opt?.hint ?? ''}`,
      });
    }
  });

export type RegistrationFormValues = z.infer<typeof registrationFormSchema>;

export const loginFormSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Ingresa un correo electrónico válido.')
    .max(160, 'El correo no puede superar 160 caracteres.'),
  phone: z
    .string()
    .trim()
    .min(10, 'Ingresa tu número de celular registrado.')
    .max(20, 'El número de celular es demasiado largo.')
    .refine(isValidMobilePhone, 'Ingresa un número de celular válido (mínimo 10 dígitos).'),
  documentNumber: z
    .string()
    .trim()
    .min(5, 'Ingresa tu número de documento registrado.')
    .max(20, 'Número de documento demasiado largo.')
    .regex(/^[A-Za-z0-9-]+$/, 'Usa únicamente letras, números o guion sin espacios ni puntos.'),
  preparedQuestion: z.string().trim().max(2000).optional(),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

