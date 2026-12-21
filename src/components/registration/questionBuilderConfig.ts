export const TEMA_OPTIONS = [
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
] as const;

export const NECESITO_OPTIONS = [
  { value: 'cuáles son los requisitos para', label: 'Requisitos' },
  { value: 'qué documentos se exigen en', label: 'Documentos exigidos' },
  { value: 'cuáles son los plazos de', label: 'Plazos' },
  { value: 'cuáles son los pasos clave de', label: 'Pasos a seguir' },
  {
    value: 'qué responsabilidades tiene la entidad en',
    label: 'Responsabilidades de la entidad',
  },
] as const;

export const FORMATO_OPTIONS = [
  { value: 'una lista de pasos', label: 'Lista de pasos' },
  { value: 'un cuadro comparativo', label: 'Cuadro comparativo' },
  { value: 'un resumen por puntos clave', label: 'Resumen por puntos clave' },
] as const;

export function buildPreparedQuestion(
  tema: string,
  necesito: string,
  formato: string,
  incluirNorma: boolean,
): string {
  const base = `Según el libro, ¿${necesito} ${tema}? Preséntalo en ${formato}`;
  return incluirNorma ? `${base} e indica el artículo o la norma que lo sustenta.` : `${base}.`;
}

export const FORM_INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base text-[#333333] placeholder:text-slate-400 focus:border-[#0F62AC] focus:outline-none focus:ring-2 focus:ring-[#0F62AC]/20 sm:py-2 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
