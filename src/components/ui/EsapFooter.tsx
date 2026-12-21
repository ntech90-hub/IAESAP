import type { ReactNode } from 'react';
import { EsapLogo } from '../EsapLogo';

interface EsapFooterProps {
  subtitle?: string;
  rightContent?: ReactNode;
}

export function EsapFooter({ subtitle, rightContent }: EsapFooterProps) {
  return (
    <footer className="bg-[#0665AD] text-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-6 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
          <EsapLogo inverted orientation="vertical" showVigilada size="sm" />
          {subtitle && <span className="text-xs text-white/90">{subtitle}</span>}
        </div>
        {rightContent && <div className="flex items-center gap-4">{rightContent}</div>}
      </div>
    </footer>
  );
}
