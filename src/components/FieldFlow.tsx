'use client';
import { UnifiedStepHeader, type UnifiedStepHeaderProps } from './UnifiedStepHeader';
import { ActionButton } from '@/components/ActionButton';
import { ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from './AppContext';

interface Action {
  label: string;
  loadingText?: string;
  onAction: () => void;
  disabled: boolean;
  hint?: string;
  danger?: boolean;
}

export function FlowActionBar({
  label,
  loadingText,
  onAction,
  disabled,
  hint,
  danger,
  busy,
  next,
}: Action & { busy?: boolean; next: boolean }) {
  const Icon = next ? ArrowRight : danger ? AlertTriangle : CheckCircle2;
  return (
    <footer className="field-action-bar shrink-0 border-t border-slate-200 bg-white px-4 pt-3 shadow-[0_-4px_14px_#0f172a08]">
      {hint && (
        <p role="status" className="mb-2 text-center text-xs text-slate-600">
          {hint}
        </p>
      )}
      <ActionButton
        isLoading={busy}
        loadingText={loadingText ?? 'กำลังดำเนินการ…'}
        type="button"
        onClick={onAction}
        disabled={busy || disabled}
        className={
          'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 ' +
          (danger ? 'bg-rose-700' : 'bg-emerald-700 active:bg-emerald-800')
        }
      >
        {label}
        <Icon size={18} />
      </ActionButton>
    </footer>
  );
}

export function FieldFlow({
  children,
  action,
  offlineMessage = 'ออฟไลน์ · รายการจะรอส่งเมื่อเชื่อมต่ออีกครั้ง',
  ...header
}: UnifiedStepHeaderProps & { children: React.ReactNode; action?: Action; offlineMessage?: string }) {
  const { isOnline } = useApp();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <UnifiedStepHeader {...header} />
      <div
        key={header.step}
        className="app-enter mobile-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4"
      >
        {!isOnline && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{offlineMessage}</p>}
        {children}
      </div>
      {action && (
        <FlowActionBar
          {...action}
          busy={header.busy}
          next={!!header.step && header.step < (header.steps?.length ?? 3)}
        />
      )}
    </div>
  );
}
