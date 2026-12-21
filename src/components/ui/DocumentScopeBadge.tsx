interface DocumentScopeBadgeProps {
  isTemporary: boolean;
  label?: string;
  size?: 'xs' | 'sm';
}

export function DocumentScopeBadge({
  isTemporary,
  label,
  size = 'sm',
}: DocumentScopeBadgeProps) {
  const sizeClass =
    size === 'xs' ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[11px]';
  const colorClass = isTemporary
    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
    : 'bg-[#0F62AC]/10 text-[#0F62AC] dark:bg-[#3C8CDC]/20 dark:text-[#69D4FF]';

  return (
    <span className={`rounded font-bold ${sizeClass} ${colorClass}`}>
      {label ?? (isTemporary ? 'Temporal' : 'Permanente')}
    </span>
  );
}
