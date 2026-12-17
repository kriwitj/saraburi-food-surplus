'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';

export function NoticeDialog({
  title,
  children,
  actions,
  onClose,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-5 text-slate-800 shadow-xl backdrop:bg-slate-950/60"
    >
      <h2 id={titleId} className="font-bold">
        {title}
      </h2>
      <div className="mt-3 text-sm">{children}</div>
      <div className="mt-5 flex flex-wrap justify-end gap-2 text-sm">{actions}</div>
    </dialog>
  );
}
