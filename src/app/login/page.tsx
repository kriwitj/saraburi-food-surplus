'use client';
import { ActionButton } from '@/components/ActionButton';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
const subscribeToHydration = () => () => {};
export default function LoginPage() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  useEffect(() => {
    // Remove credentials left in the address bar by an older, unhydrated form.
    const url = new URL(window.location.href);
    if (url.searchParams.has('username') || url.searchParams.has('password')) {
      url.searchParams.delete('username');
      url.searchParams.delete('password');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const view = new URLSearchParams(window.location.search).get('view');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.get('username'),
          password: form.get('password'),
          desktop:
            view === 'desktop' || (view !== 'field' && window.matchMedia('(min-width: 1024px)').matches),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setBusy(false);
        setError(body.error || 'เข้าสู่ระบบไม่สำเร็จ');
        return;
      }
      window.location.href = body.redirectTo || '/field';
    } catch {
      setBusy(false);
      setError('เชื่อมต่อระบบไม่ได้ กรุณาลองอีกครั้ง');
    }
  }
  return (
    <div className="min-h-dvh flex items-center justify-center p-5 bg-gradient-to-br from-emerald-50 via-white to-orange-50">
      <main className="w-full max-w-md bg-white p-7 rounded-2xl shadow-lg space-y-5">
        <Link href="/" className="text-xs text-emerald-700 hover:underline">
          ← กลับหน้าโครงการ
        </Link>
        <h1 className="text-xl font-bold text-emerald-800">Saraburi Food Surplus</h1>
        <p className="text-sm">เข้าสู่ระบบสำหรับเจ้าหน้าที่รับและส่งต่ออาหาร</p>
        <form method="post" action="/api/auth/login" onSubmit={submit} className="space-y-4">
          <label className="block text-sm">
            ชื่อผู้ใช้
            <input
              name="username"
              autoComplete="username"
              required
              maxLength={80}
              className="mt-1 block w-full border rounded-lg p-3"
            />
          </label>
          <label className="block text-sm">
            รหัสผ่าน
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
              className="mt-1 block w-full border rounded-lg p-3"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          )}
          <ActionButton
            type="submit"
            isLoading={busy}
            loadingText="กำลังเข้าสู่ระบบ…"
            disabled={!ready || busy}
            className="w-full rounded-lg p-3 bg-emerald-700 text-white disabled:opacity-50"
          >
            {ready ? 'เข้าสู่ระบบ' : 'กำลังโหลดระบบ...'}
          </ActionButton>
          <noscript>
            <p className="text-sm text-rose-700">กรุณาเปิด JavaScript ในเบราว์เซอร์เพื่อเข้าสู่ระบบ</p>
          </noscript>
        </form>
        <p className="text-xs text-slate-500">หากยังไม่มีบัญชีหรือลืมรหัสผ่าน กรุณาติดต่อผู้ดูแลโครงการ</p>
      </main>
    </div>
  );
}
