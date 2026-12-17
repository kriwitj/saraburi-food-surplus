'use client';
import { useTransition, type ComponentPropsWithoutRef } from 'react';
import { useLinkStatus } from 'next/link';
import { LoaderCircle } from 'lucide-react';

export function Spinner() {
  return (
    <LoaderCircle size={17} aria-hidden="true" className="inline-block shrink-0 motion-safe:animate-spin" />
  );
}

export function NavigationProgress() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-1 bg-emerald-400 motion-safe:animate-pulse"
    >
      <span className="sr-only">กำลังเปิดหน้า…</span>
    </span>
  ) : null;
}

type Props = ComponentPropsWithoutRef<'button'> & {
  isLoading?: boolean;
  loadingText?: string;
  action?: () => Promise<void>;
};

export function ActionButton({
  isLoading = false,
  loadingText = 'กำลังบันทึก…',
  action,
  disabled,
  children,
  onClick,
  type,
  ...props
}: Props) {
  const [pending, start] = useTransition();
  const busy = isLoading || pending;
  return (
    <button
      {...props}
      type={type ?? 'button'}
      disabled={disabled || busy}
      aria-busy={busy}
      onClick={action ? () => start(action) : onClick}
    >
      {busy ? (
        <span role="status" className="inline-flex items-center justify-center gap-2 align-middle">
          <Spinner />
          {loadingText}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
