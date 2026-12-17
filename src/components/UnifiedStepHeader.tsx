'use client';

import { ChevronLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { HorizontalStepper } from './HorizontalStepper';

export interface UnifiedStepHeaderProps {
  title: string;
  step?: number;
  steps?: readonly string[];
  onBack?: () => void;
  busy?: boolean;
}

export function UnifiedStepHeader({ title, step, steps, onBack, busy }: UnifiedStepHeaderProps) {
  const router = useRouter();

  return (
    <header className="mobile-app-header sticky top-0 z-20 shrink-0 bg-emerald-800 pb-1 [--app-header-top-space:4px] text-white shadow-sm">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 sm:gap-3">
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-self-start rounded-xl bg-white/15 px-2 text-xs font-medium hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50"
          disabled={busy}
          onClick={onBack ?? (() => router.replace('/field'))}
        >
          <ChevronLeft size={16} aria-hidden />
          ย้อนกลับ
        </button>
        <h1
          aria-live="polite"
          className="min-w-0 text-center text-sm leading-tight font-semibold break-words"
        >
          {title}
        </h1>
        {step && steps?.length ? <HorizontalStepper current={step} steps={steps} /> : null}
      </div>
    </header>
  );
}
