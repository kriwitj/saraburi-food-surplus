'use client';
import { ActionButton } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import { ProductImageField } from '@/components/ProductImage';
import { useState } from 'react';
export const n = (v: unknown, digits = 0) =>
  Number(v ?? 0).toLocaleString('th-TH', { maximumFractionDigits: digits });
export function Panel({
  title,
  subtitle,
  children,
  actions,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap justify-between gap-3 items-center">
        <div>
          <h2 className="font-semibold text-sm">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500 mt-1">{subtitle}</p>}
        </div>
        {actions}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
export function DataTable<T extends object>({
  rows,
  columns,
  onRow,
  loading,
  empty = 'ยังไม่มีข้อมูลในช่วงที่เลือก',
}: {
  rows: T[];
  columns: { label: string; key?: keyof T; render?: (row: T) => React.ReactNode }[];
  onRow?: (row: T) => void;
  empty?: string;
  loading?: boolean;
}) {
  if (loading) return <ListSkeleton variant="table" rows={5} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-xs text-left">
        <thead>
          <tr className="text-[10px] text-slate-500 border-b border-slate-200">
            {columns.map((c) => (
              <th key={c.label} className="px-3 py-3 font-medium whitespace-nowrap">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={String((r as { id?: string }).id ?? i)}
              className={`border-b border-slate-100 hover:bg-emerald-50/40 ${onRow ? 'cursor-pointer' : ''}`}
              tabIndex={onRow ? 0 : undefined}
              onClick={() => onRow?.(r)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onRow?.(r);
              }}
            >
              {columns.map((c) => (
                <td key={c.label} className="px-3 py-3 align-middle">
                  {c.render ? c.render(r) : String(c.key ? (r[c.key] ?? '—') : '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="text-center text-xs text-slate-400 py-12">{empty}</p>}
    </div>
  );
}
export function Status({ value }: { value: string }) {
  const labels: Record<string, string> = {
    NO_GOODS: 'ไม่มีสินค้า',
    REJECTED: 'ไม่ผ่านเกณฑ์',
    RECEIVED: 'รับเข้าแล้ว',
    TRANSFERRED: 'โอนแล้ว',
    DELIVERED: 'ส่งมอบแล้ว',
    EXPIRED: 'หมดอายุ',
    NEAR_EXPIRY: 'ใกล้หมดอายุ',
    NO_EXPIRY: 'ยังไม่ระบุวันหมดอายุ',
    AGING: 'ค้างเกิน 24 ชั่วโมง',
  };
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[10px] whitespace-nowrap ${['EXPIRED', 'REJECTED'].includes(value) ? 'bg-rose-50 text-rose-700' : ['NEAR_EXPIRY', 'NO_EXPIRY', 'AGING'].includes(value) ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}
    >
      {labels[value] ?? value}
    </span>
  );
}
export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'password' | 'checkbox' | 'textarea' | 'select';
  required?: boolean;
  options?: { value: string | number; label: string }[];
  nullable?: boolean;
  min?: number;
  max?: number;
  step?: string;
}
export function EditForm({
  title,
  initial,
  fields,
  onSave,
  onClose,
  auditReasonFor,
}: {
  title: string;
  initial: Record<string, unknown>;
  fields: Field[];
  onSave: (v: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
  auditReasonFor?: 'merge' | 'verified' | 'active';
}) {
  const [imageId, setImageId] = useState<string | null>((initial.imageId as string | null) ?? null);
  const [needsReason, setNeedsReason] = useState(auditReasonFor === 'merge');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-form-title"
        className="w-full max-w-xl bg-white rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between px-6 py-4 border-b">
          <h2 id="edit-form-title" className="font-semibold">
            {title}
          </h2>
          <button disabled={busy || uploading} aria-label="ปิด" onClick={onClose}>
            ✕
          </button>
        </div>
        <form
          className="p-6 space-y-4"
          onChange={(event) => {
            if (auditReasonFor && auditReasonFor !== 'merge') {
              const checked = new FormData(event.currentTarget).has(auditReasonFor);
              setNeedsReason(Boolean(initial[auditReasonFor]) !== checked);
            }
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (uploading || busy) return;
            setBusy(true);
            setError('');
            const form = new FormData(e.currentTarget);
            const values: Record<string, unknown> = { ...initial };
            for (const f of fields) {
              const value = form.get(f.name);
              values[f.name] =
                f.type === 'checkbox'
                  ? value === 'on'
                  : f.type === 'number'
                    ? value === '' && f.nullable
                      ? null
                      : Number(value)
                    : value === '' && f.nullable
                      ? null
                      : String(value ?? '');
            }
            if (needsReason) values.reason = String(form.get('auditReason') ?? '').trim();
            if (initial.action === 'product') values.imageId = imageId;
            if (values.password === '') delete values.password;
            try {
              await onSave(values);
              onClose();
            } catch (e) {
              setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
            } finally {
              setBusy(false);
            }
          }}
        >
          {fields.map((f) => (
            <label key={f.name} className="block text-xs text-slate-600">
              {f.type === 'checkbox' ? (
                <>
                  <input
                    type="checkbox"
                    name={f.name}
                    defaultChecked={Boolean(initial[f.name])}
                    className="mr-2 accent-emerald-700"
                  />
                  {f.label}
                </>
              ) : (
                <>
                  {f.label}
                  {f.required ? ' *' : ''}
                  {f.type === 'select' ? (
                    <select
                      className="console-input block w-full mt-1"
                      name={f.name}
                      defaultValue={String(initial[f.name] ?? '')}
                      required={f.required}
                    >
                      {f.nullable && <option value="">ไม่ระบุ</option>}
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea
                      className="console-input block w-full mt-1"
                      name={f.name}
                      defaultValue={String(initial[f.name] ?? '')}
                      required={f.required}
                      minLength={f.min}
                      maxLength={f.max}
                    />
                  ) : (
                    <input
                      className="console-input block w-full mt-1"
                      name={f.name}
                      type={f.type ?? 'text'}
                      defaultValue={String(initial[f.name] ?? '')}
                      required={f.required}
                      min={f.min}
                      max={f.max}
                      minLength={f.type === 'password' ? 12 : undefined}
                      step={f.step}
                    />
                  )}
                </>
              )}
            </label>
          ))}
          {needsReason && (
            <label className="block text-xs font-semibold">
              เหตุผลสำหรับการเปลี่ยนแปลงนี้
              <textarea
                className="console-input mt-1 block w-full"
                name="auditReason"
                required
                minLength={8}
                maxLength={500}
              />
            </label>
          )}
          {initial.action === 'product' && (
            <ProductImageField value={imageId} onChange={setImageId} onBusy={setUploading} />
          )}
          {error && (
            <p role="alert" className="text-xs text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button
              disabled={busy || uploading}
              type="button"
              onClick={onClose}
              className="console-secondary"
            >
              ยกเลิก
            </button>
            <ActionButton
              type="submit"
              isLoading={busy || uploading}
              loadingText={uploading ? 'กำลังอัปโหลดรูป…' : 'กำลังบันทึก…'}
              disabled={busy || uploading}
              className="console-primary"
            >
              บันทึกข้อมูล
            </ActionButton>
          </div>
        </form>
      </section>
    </div>
  );
}
