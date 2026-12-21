import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  title: string;
  titleId: string;
  maxWidthClass?: string;
  closeLabel?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function ModalDialog({
  open,
  title,
  titleId,
  maxWidthClass = 'max-w-lg',
  closeLabel = 'Cerrar',
  onClose,
  children,
  footer,
}: ModalDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
    >
      <div
        className={`flex max-h-[90dvh] w-full flex-col ${maxWidthClass} rounded-lg border border-[#D8E0EA] bg-white p-5 text-[#333333] shadow-xl sm:p-6 dark:border-slate-700 dark:bg-[#0F2038] dark:text-slate-100`}
      >
        <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-extrabold text-[#002E6D] dark:text-white">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto">{children}</div>
        {footer && <div className="mt-5 flex shrink-0 justify-end gap-2 sm:mt-6">{footer}</div>}
      </div>
    </div>
  );
}
