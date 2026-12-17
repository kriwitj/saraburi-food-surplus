import { Minus, Plus, Trash2 } from 'lucide-react';
import type { ProductMaster } from '@/lib/types';
import { ProductImage } from './ProductImage';

export function StoreProductCard({
  product,
  quantity,
  onChange,
  onRemove,
}: {
  product: ProductMaster;
  quantity: number;
  onChange: (quantity: number) => void;
  onRemove: () => void;
}) {
  const control = 'grid size-10 place-items-center rounded-lg border border-slate-300 disabled:opacity-40';
  return (
    <article className="relative space-y-3 rounded-xl border border-slate-200 p-3">
      <button
        type="button"
        aria-label={'ลบ ' + product.name}
        onClick={onRemove}
        className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-rose-700 hover:bg-rose-50"
      >
        <Trash2 size={17} />
      </button>
      <div className="flex items-center gap-2 pr-9">
        <ProductImage imageId={product.imageId} name={product.name} />
        <div className="min-w-0 break-words">
          <h3 className="font-semibold">{product.name}</h3>
          <p className="text-xs text-slate-600">{product.weightGrams} กรัม/ชิ้น</p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          aria-label={'ลด ' + product.name}
          disabled={quantity <= 1}
          onClick={() => onChange(quantity - 1)}
          className={control}
        >
          <Minus size={16} />
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={100000}
          step={1}
          aria-label={'จำนวน ' + product.name}
          className="w-24 rounded-lg border border-slate-300 p-2 text-center"
          value={quantity || ''}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <button
          type="button"
          aria-label={'เพิ่ม ' + product.name}
          disabled={quantity >= 100000}
          onClick={() => onChange(Math.max(1, quantity + 1))}
          className={control}
        >
          <Plus size={16} />
        </button>
      </div>
    </article>
  );
}
