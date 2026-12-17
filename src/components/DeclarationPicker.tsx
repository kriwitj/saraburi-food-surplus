import type { Declaration } from '@/lib/types';

export function DeclarationPicker({
  pending,
  value,
  onChange,
}: {
  pending: Declaration[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (pending.length < 2) return null;
  return (
    <label className="block space-y-2 text-sm font-semibold">
      <span>เลือกใบแจ้งอาหาร · รอรับ {pending.length} รายการ</span>
      <select
        className="block w-full rounded-xl border border-slate-300 bg-white p-3"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {pending.map((entry, index) => (
          <option key={entry.id} value={entry.id}>
            รอบ {index + 1} · {entry.stamp} น. · {entry.total} ชิ้น ·{' '}
            {entry.mode === 'ITEMIZED' ? 'แยกสินค้า' : 'ยอดรวม'}
          </option>
        ))}
      </select>
    </label>
  );
}
