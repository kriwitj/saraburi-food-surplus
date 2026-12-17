'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

/** Dedicated app entry at /homescreen; never overlays the public landing page. */
export function AppSplash() {
  const router = useRouter();
  const artwork = useRef<HTMLImageElement>(null);
  const [phase, setPhase] = useState<'loading' | 'leaving'>('loading');

  useEffect(() => {
    const root = document.documentElement;
    const view = new URLSearchParams(window.location.search).get('view');
    const target = view === 'field' || view === 'desktop' ? `/workspace?view=${view}` : '/workspace';
    const image = artwork.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let finished = false;
    let exitTimer = 0;
    let minimumTimer = 0;
    // Cache Components can preserve this page's state between visits.
    const introFrame = window.requestAnimationFrame(() => setPhase('loading'));
    const listeners: (() => void)[] = [];
    const loaded = (target: EventTarget, events: string[]) => new Promise<void>(resolve => {
      const done = () => { events.forEach(event => target.removeEventListener(event, done)); resolve(); };
      events.forEach(event => target.addEventListener(event, done, { once: true }));
      listeners.push(() => events.forEach(event => target.removeEventListener(event, done)));
    });
    const reveal = () => {
      if (disposed || finished) return;
      finished = true;
      setPhase('leaving');
      exitTimer = window.setTimeout(() => {
        delete root.dataset.appLaunching;
        router.replace(target);
      }, reducedMotion ? 0 : 320);
    };

    root.dataset.appLaunching = 'true';
    const artworkReady = !image || image.complete ? Promise.resolve() : loaded(image, ['load', 'error']);
    const documentReady = document.readyState === 'complete' ? Promise.resolve() : loaded(window, ['load']);
    const fontsReady = document.fonts.ready.catch(() => undefined);
    const minimum = new Promise<void>(resolve => { minimumTimer = window.setTimeout(resolve, reducedMotion ? 150 : 1100); });
    // A failed image or slow network must never trap the user behind the splash.
    const maximumTimer = window.setTimeout(reveal, 6500);
    void Promise.all([artworkReady, documentReady, fontsReady, minimum]).then(reveal);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(introFrame);
      window.clearTimeout(maximumTimer);
      window.clearTimeout(minimumTimer);
      window.clearTimeout(exitTimer);
      listeners.forEach(remove => remove());
      delete root.dataset.appLaunching;
    };
  }, [router]);

  return <div className="app-splash" data-phase={phase} role="status" aria-label="กำลังเปิด Saraburi Food Surplus" aria-live="polite">
    <div className="app-splash-artwork">
      <Image ref={artwork} src="/images/load-page-init.jpeg" alt="" fill preload sizes="(min-aspect-ratio: 9/16) 56.25vh, 100vw" className="object-contain"/>
      <div className="app-splash-loader">
        <span className="app-splash-spinner" aria-hidden="true"/>
        <div className="app-splash-track" role="progressbar" aria-label="กำลังเตรียมระบบ" aria-valuetext={phase === 'leaving' ? 'พร้อมเปิดใช้งาน' : 'กำลังเตรียมพื้นที่ทำงาน'}>
          <span className="app-splash-fill"/>
        </div>
        <p>{phase === 'leaving' ? 'พร้อมส่งต่อทุกความใส่ใจ' : 'กำลังเตรียมพื้นที่ทำงาน…'}</p>
      </div>
    </div>
  </div>;
}
