'use client';
import { Spinner } from '@/components/ActionButton';
import { useRef, useState } from 'react';
import Image from 'next/image';
import { useApp } from './AppContext';
export function PhotoUpload({
  purpose,
  value,
  onChange,
  onBusy,
}: {
  purpose: 'pickup' | 'delivery' | 'declaration';
  value: string;
  onChange: (url: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { data } = useApp();
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('เลือกรูป JPEG, PNG หรือ WebP ไม่เกิน 10 MB');
      return;
    }
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.set('file', file);
      form.set('purpose', purpose);
      const res = await fetch('/api/photos', {
        method: 'POST',
        headers: { 'x-sfs-actor-id': data?.activeUser.id ?? '' },
        body: form,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'อัปโหลดไม่สำเร็จ');
      onChange(json.photoUrl);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  const accept = 'image/jpeg,image/png,image/webp';
  return (
    <div className="space-y-2 text-xs">
      <input
        aria-label="ถ่ายรูปหลักฐาน"
        ref={camera}
        type="file"
        accept={accept}
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        aria-label="เลือกไฟล์รูปหลักฐาน"
        ref={picker}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => camera.current?.click()}
          className="rounded-lg bg-emerald-700 text-white p-2"
        >
          ถ่ายรูป
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => picker.current?.click()}
          className="rounded-lg border p-2"
        >
          เลือกไฟล์รูป
        </button>
      </div>
      {busy && (
        <p role="status">
          <Spinner /> กำลังอัปโหลด…
        </p>
      )}
      {error && (
        <p role="alert" className="text-rose-700">
          {error}
        </p>
      )}
      {value && (
        <>
          <p className="text-emerald-700">อัปโหลดรูปหลักฐานแล้ว ✓</p>
          <Image
            unoptimized
            width={320}
            height={200}
            src={value}
            alt="รูปหลักฐานที่อัปโหลด"
            className="h-auto w-auto max-w-full max-h-40 rounded-lg object-contain"
          />
        </>
      )}
      <p className="text-slate-500">JPEG, PNG, WebP ไม่เกิน 10 MB ต้องเชื่อมต่ออินเทอร์เน็ตขณะอัปโหลด</p>
    </div>
  );
}
