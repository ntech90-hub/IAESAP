import { AlertCircle, CheckCircle2 } from 'lucide-react';

interface StatusBannerProps {
  kind: 'success' | 'error';
  text: string;
  onDismiss?: () => void;
}

export function StatusBanner({ kind, text, onDismiss }: StatusBannerProps) {
  const isSuccess = kind === 'success';
  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm ${
        isSuccess
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
          : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
      }`}
    >
      <div className="flex items-center gap-2">
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : (
          <AlertCircle className="h-4 w-4 shrink-0" />
        )}
        <span>{text}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-semibold underline shrink-0"
        >
          Cerrar
        </button>
      )}
    </div>
  );
}
