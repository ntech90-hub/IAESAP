import { z } from 'zod';
import type { DocumentType } from './types.ts';

export const DOCUMENT_TYPES: DocumentType[] = ['CC', 'CE', 'TI', 'PA', 'PEP', 'PPT', 'NIT'];

const NAME_REGEX = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]{3,150}$/;

export function validateDocumentNumber(type: DocumentType, raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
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
    default:
      return false;
  }
}

export function documentNumberHint(type: DocumentType): string {
  switch (type) {
    case 'CC':
      return 'Solo números (5 a 12 dígitos).';
    case 'TI':
      return 'Solo números (6 a 12 dígitos).';
    case 'NIT':
      return 'Solo números, con dígito de verificación opcional (ej. 800123456-7).';
    case 'PEP':
    case 'PPT':
      return 'Solo números (5 a 15 dígitos).';
    case 'PA':
    case 'CE':
      return 'Alfanumérico sin espacios (5 a 20 caracteres).';
  }
}

const PHONE_ALLOWED_RE = /^\+?[\d\s()-]{10,20}$/;

export function normalizePhone(raw: string): string {
  return raw.replace(/[\s()-]/g, '').trim();
}

export function isValidMobilePhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!PHONE_ALLOWED_RE.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export const registrationSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(3, 'El nombre completo debe tener al menos 3 caracteres.')
      .max(150, 'El nombre es demasiado largo.')
      .regex(NAME_REGEX, 'Usa únicamente letras, tildes, ñ y espacios.'),
    documentType: z.enum(['CC', 'CE', 'TI', 'PA', 'PEP', 'PPT', 'NIT']),
    documentNumber: z.string().trim().min(5, 'Número de documento muy corto.').max(20),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Ingresa un correo electrónico válido.')
      .max(160, 'El correo electrónico es demasiado largo.'),
    phone: z
      .string()
      .trim()
      .min(10, 'Ingresa un número de celular válido (ej. 3001234567).')
      .max(20, 'El número de celular es demasiado largo.')
      .refine(isValidMobilePhone, 'Ingresa un número de celular válido (mínimo 10 dígitos).'),
    entity: z
      .string()
      .trim()
      .min(2, 'Indica la entidad a la que perteneces.')
      .max(200, 'El nombre de la entidad es demasiado largo.'),
    position: z
      .string()
      .trim()
      .min(2, 'Indica tu cargo.')
      .max(150, 'El cargo es demasiado largo.'),
    workspaceId: z.string().trim().max(120).optional(),
    consentAccepted: z.literal(true, {
      error: 'Debes aceptar la política de tratamiento de datos personales (Ley 1581 de 2012).',
    }),
  })
  .superRefine((data, ctx) => {
    if (!validateDocumentNumber(data.documentType, data.documentNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['documentNumber'],
        message: `Formato inválido para ${data.documentType}. ${documentNumberHint(data.documentType)}`,
      });
    }
  });

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export const userLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Ingresa un correo electrónico válido.')
    .max(160, 'El correo electrónico es demasiado largo.'),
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
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Ingresa un correo electrónico válido.'),
  password: z.string().min(6, 'Ingresa tu contraseña.'),
});

export const chatMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, 'Escribe una pregunta más específica.')
    .max(2000, 'La consulta no puede superar los 2.000 caracteres.'),
});

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'El nombre del workspace debe tener al menos 3 caracteres.')
    .max(100, 'El nombre es demasiado largo.')
    .regex(/^[^\u0000-\u001f\u007f]+$/, 'El nombre contiene caracteres no permitidos.'),
  description: z
    .string()
    .trim()
    .max(500, 'La descripción es demasiado larga.')
    .regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/, 'La descripción contiene caracteres no permitidos.')
    .optional(),
});

export const assignDocumentsSchema = z.object({
  documentIds: z
    .array(z.string().trim().min(1).max(100))
    .min(1, 'Debes seleccionar al menos un documento.')
    .max(100, 'No puedes asignar más de 100 documentos a la vez.')
    .refine((documentIds) => new Set(documentIds).size === documentIds.length, {
      message: 'La lista contiene documentos duplicados.',
    }),
});

export function sanitizeTextInput(input: string): string {
  // Neutraliza caracteres de control sin alterar tildes, ñ ni puntuación legítima
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}
