import { X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 id="privacy-modal-title" className="text-lg font-semibold">
            Política de Tratamiento de Datos Personales
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar política de datos"
            className="rounded-md p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <p className="font-medium text-slate-900 dark:text-slate-100">
            Cumplimiento de la Ley 1581 de 2012 y el Decreto Reglamentario 1377 de 2013 (Colombia)
          </p>
          <p>
            Al registrarte en esta plataforma autorizas de manera previa, expresa e informada el
            tratamiento de tus datos básicos de identificación (nombre completo, tipo y número de
            documento, entidad y cargo) junto con la fecha, hora e IP de aceptación del consentimiento.
          </p>
          <div>
            <h3 className="mb-1 font-semibold text-slate-900 dark:text-slate-100">
              1. Finalidad del tratamiento
            </h3>
            <p>
              Identificar al funcionario o administrador que realiza consultas sobre la documentación
              técnica del proyecto, conservar el historial de conversaciones con fines de auditoría
              institucional y mejorar la trazabilidad del soporte documental.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-slate-900 dark:text-slate-100">
              2. Derechos del titular (ARCO)
            </h3>
            <p>
              Como titular puedes conocer, actualizar, rectificar y solicitar la supresión de tus
              datos personales, así como revocar la autorización otorgada, mediante solicitud escrita
              dirigida al administrador responsable de la entidad.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-slate-900 dark:text-slate-100">
              3. Seguridad y confidencialidad
            </h3>
            <p>
              Los datos se almacenan bajo medidas técnicas y administrativas orientadas a prevenir su
              acceso no autorizado, pérdida o alteración. No se comercializan ni comparten con
              terceros ajenos a la operación del proyecto.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[#0F62AC] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#002E6D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C8CDC] whitespace-nowrap shrink-0"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
