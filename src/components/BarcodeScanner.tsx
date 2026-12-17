'use client';
import { Spinner } from './ActionButton';
import { useEffect, useRef, useState } from 'react';
import type { IScannerControls } from '@zxing/browser';
export function BarcodeScanner({ onScan }: { onScan: (barcode: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const callback = useRef(onScan);
  useEffect(() => {
    callback.current = onScan;
  }, [onScan]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function start() {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
          throw new Error(
            'กล้องต้องเปิดผ่าน HTTPS หรือ localhost กรุณาใช้ช่องกรอกบาร์โค้ดหากเปิดกล้องไม่ได้',
          );
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        if (cancelled || !video.current) return;
        const control = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } },
          video.current,
          (result, _error, scanner) => {
            if (result && !cancelled) {
              cancelled = true;
              scanner.stop();
              controls.current = null;
              setOpen(false);
              callback.current(result.getText());
            }
          },
        );
        if (cancelled) control.stop();
        else controls.current = control;
      } catch (error) {
        if (!cancelled) {
          setError(
            error instanceof DOMException && error.name === 'NotAllowedError'
              ? 'กรุณาอนุญาตให้เว็บไซต์ใช้กล้อง แล้วลองอีกครั้ง'
              : error instanceof DOMException && error.name === 'NotFoundError'
                ? 'ไม่พบกล้องบนอุปกรณ์นี้ กรุณากรอกบาร์โค้ดแทน'
                : error instanceof Error
                  ? error.message
                  : 'เปิดกล้องไม่ได้ กรุณาตรวจสิทธิ์กล้อง',
          );
          setOpen(false);
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      controls.current?.stop();
      controls.current = null;
    };
  }, [open]);
  return (
    <div className="space-y-2">
      {open && (
        <div className="relative overflow-hidden rounded-xl bg-slate-900">
          <video
            ref={video}
            muted
            playsInline
            onPlaying={() => setStreaming(true)}
            className="block w-full min-h-36"
            aria-label="ภาพกล้องสแกนบาร์โค้ด"
          />
          {!streaming && (
            <p
              role="status"
              className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-900 text-sm text-white"
            >
              <Spinner /> กำลังเปิดกล้อง…
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          setError('');
          setStreaming(false);
          setOpen(!open);
        }}
        className="w-full p-3 rounded-xl bg-emerald-700 text-white font-semibold"
      >
        {open ? 'ปิดกล้อง' : 'เปิดกล้องสแกนบาร์โค้ด'}
      </button>
      {error && (
        <p role="alert" className="text-xs text-rose-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <input
          aria-label="เลขบาร์โค้ด"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          placeholder="กรอกบาร์โค้ด / เครื่องอ่านบาร์โค้ด"
          inputMode="numeric"
          className="min-w-0 flex-1 rounded-lg border p-2 text-xs"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (manual.trim()) {
                onScan(manual.trim());
                setManual('');
              }
            }
          }}
        />
        <button
          type="button"
          className="p-2 border rounded-lg text-xs"
          onClick={() => {
            if (manual.trim()) {
              onScan(manual.trim());
              setManual('');
            }
          }}
        >
          ค้นหา
        </button>
      </div>
      <p className="text-xs text-slate-500">สแกนครั้งละ 1 ชิ้น แล้วเปิดกล้องอีกครั้งเพื่อสแกนชิ้นถัดไป</p>
    </div>
  );
}
