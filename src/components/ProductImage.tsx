'use client';
import { Spinner } from '@/components/ActionButton';
import Image from 'next/image';
import { useState } from 'react';
import { useApp } from './AppContext';

export function ProductImage({ imageId, name }: { imageId?: string | null; name: string }) {
  const [failed, setFailed] = useState<string>();
  return (
    <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-center text-[10px] font-normal text-slate-600">
      {!imageId ? (
        'ไม่มีรูป'
      ) : failed === imageId ? (
        'ไม่พบรูป'
      ) : (
        <Image
          width={56}
          height={56}
          unoptimized
          src={'/api/products/images/' + imageId}
          alt={'รูปสินค้า ' + name}
          className="h-full w-full object-contain"
          onError={() => setFailed(imageId)}
        />
      )}
    </span>
  );
}

export function ProductImageField({
  value,
  onChange,
  onBusy,
}: {
  value?: string | null;
  onChange: (id: string | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { data } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setError('');
    if (file.size > 10 * 1024 * 1024) {
      setError('รูปต้องไม่เกิน 10 MB');
      return;
    }
    onBusy(true);
    setBusy(true);
    try {
      const body = new FormData();
      body.set('purpose', 'product');
      body.set('file', file);
      const res = await fetch('/api/photos', {
        method: 'POST',
        body,
        headers: { 'x-sfs-actor-id': data?.activeUser.id ?? '' },
      });
      const json = await res.json();
      if (!res.ok || !json.imageId) throw Error(json.error || 'อัปโหลดไม่สำเร็จ');
      onChange(json.imageId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'อัปโหลดไม่สำเร็จ');
    } finally {
      onBusy(false);
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="min-w-0 text-xs">
      <legend className="mb-2 font-medium">รูปสินค้า (ไม่บังคับ)</legend>
      <div className="flex items-center gap-3">
        <ProductImage imageId={value} name="ตัวอย่าง" />
        <div className="min-w-0">
          <input
            type="file"
            aria-label="เลือกรูปสินค้า"
            accept="image/jpeg,image/png,image/webp"
            className="w-full file:rounded-lg file:bg-emerald-50 file:text-emerald-800 file:p-2"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = '';
            }}
          />
          <p className="mt-1 text-slate-500">
            {busy ? (
              <span role="status">
                <Spinner /> กำลังอัปโหลด…
              </span>
            ) : (
              'JPEG, PNG, WebP ไม่เกิน 10 MB'
            )}
          </p>
        </div>
        {value && (
          <button
            type="button"
            className="shrink-0 text-rose-700 underline"
            onClick={() => {
              onChange(null);
              setError('');
            }}
          >
            ลบรูป
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-rose-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}
