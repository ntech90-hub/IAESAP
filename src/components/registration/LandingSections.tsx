import {
  ClipboardList,
  FileCheck2,
  FilePenLine,
  Gavel,
  HardHat,
  Landmark,
  LifeBuoy,
  MessageSquareText,
  UserCheck,
} from 'lucide-react';

interface LandingSectionsProps {
  onOpenHelp: () => void;
}

const STEPS = [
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
];

const PROFILES = [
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
];

export function LandingSections({ onOpenHelp }: LandingSectionsProps) {
  return (
    <>
      <section id="como-funciona" className="bg-white py-12 sm:py-16 dark:bg-[#0A1628]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-2xl font-extrabold text-[#002E6D] sm:text-3xl dark:text-white">
            Cómo <span className="font-normal text-[#0F62AC] dark:text-[#69D4FF]">funciona</span>
          </h2>
          <p className="mt-2 text-center text-sm text-slate-600 sm:text-base dark:text-slate-400">
            Cuatro pasos, de la duda a la respuesta con su fuente.
          </p>

          <ol className="mt-8 grid grid-cols-1 gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  className="rounded-lg border border-[#D8E0EA] bg-[#F5F7FA] p-5 text-center sm:p-6 dark:border-slate-800 dark:bg-[#0F2038]"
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

      <section id="para-quien" className="bg-[#F5F7FA] py-12 sm:py-16 dark:bg-[#0F2038]/50">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-2xl font-extrabold text-[#002E6D] sm:text-3xl dark:text-white">
            ¿Para quién{' '}
            <span className="font-normal text-[#0F62AC] dark:text-[#69D4FF]">es?</span>
          </h2>
          <p className="mt-2 text-center text-sm text-slate-600 sm:text-base dark:text-slate-400">
            Para servidores públicos de municipios, en especial de 4.ª y 5.ª categoría.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:mt-10 md:grid-cols-2">
            {PROFILES.map((profile) => {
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

      <section id="ayuda" className="bg-white py-12 sm:py-16 dark:bg-[#0A1628]">
        <div className="mx-auto max-w-6xl space-y-6 px-4 sm:space-y-8 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-5 rounded-lg border border-[#0F62AC]/25 bg-[#002E6D] p-6 text-white sm:gap-6 sm:p-8 md:flex-row md:items-center dark:border-slate-700 dark:bg-[#0F2038]">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#9EE0FF] sm:h-14 sm:w-14">
                <LifeBuoy className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white sm:text-2xl">¿Necesitas ayuda?</h2>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-sky-100">
                  Si el asistente no carga, tienes dudas sobre cómo preparar tu pregunta o cómo
                  adjuntar documentos adicionales, aquí te guiamos paso a paso.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenHelp}
              className="w-full shrink-0 rounded-md bg-white px-5 py-2.5 text-center text-sm font-bold text-[#002E6D] transition-colors hover:bg-[#9EE0FF] md:w-auto"
            >
              Ir a la ayuda
            </button>
          </div>

          <div className="mx-auto max-w-3xl rounded-lg border-l-4 border-[#0F62AC] bg-[#F5F7FA] px-4 py-3.5 text-sm text-[#333333] sm:px-5 sm:py-4 dark:border-[#3C8CDC] dark:bg-[#0F2038] dark:text-slate-200">
            <strong>Es orientación, no concepto jurídico.</strong> Antes de decidir, verifica la
            respuesta con tu oficina jurídica o de contratación y con la norma vigente.
          </div>
        </div>
      </section>
    </>
  );
}
