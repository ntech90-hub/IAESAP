import { ModalDialog } from '../ui/ModalDialog';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Guía rápida de uso"
      titleId="titulo-ayuda"
      closeLabel="Cerrar ayuda"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-bold text-white hover:bg-[#002E6D]"
        >
          Entendido
        </button>
      }
    >
      <ol className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <li>
          <strong>1. Prepara tu consulta:</strong> elige la modalidad o etapa, qué necesitas saber y
          el formato deseado. Puedes editar libremente el texto antes de entrar.
        </li>
        <li>
          <strong>2. Regístrate una sola vez:</strong> ingresa tu nombre, documento, correo
          electrónico, celular, entidad y cargo. En próximas visitas usa la pestaña{' '}
          <strong>Iniciar sesión</strong> con tu correo, celular y número de documento para
          retomar tus conversaciones.
        </li>
        <li>
          <strong>3. Adjunta documentos si lo necesitas:</strong> dentro del chat puedes cargar
          PDF, Word, Excel, PowerPoint u otros archivos para análisis completo en el workspace.
        </li>
        <li>
          <strong>4. Verifica cada cita:</strong> haz clic en los números junto a cada afirmación
          para abrir el extracto y validar la norma vigente.
        </li>
      </ol>
    </ModalDialog>
  );
}

interface CreditsModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreditsModal({ open, onClose }: CreditsModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Créditos - Atribución"
      titleId="titulo-creditos"
      maxWidthClass="max-w-md"
      closeLabel="Cerrar créditos"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-bold text-white hover:bg-[#002E6D]"
        >
          Cerrar
        </button>
      }
    >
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
    </ModalDialog>
  );
}
