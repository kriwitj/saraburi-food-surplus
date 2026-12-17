'use client';

import { useEffect } from 'react';

/** Keep the field shell inside Safari's visible viewport, including keyboard panning. */
export function useFieldViewport() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let frame = 0;
    const update = () => {
      frame = 0;
      // Let users pinch to zoom without resizing/repositioning the app under them.
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) return;
      root.style.setProperty('--field-viewport-height', `${viewport?.height ?? window.innerHeight}px`);
      root.style.setProperty('--field-viewport-top', `${viewport?.offsetTop ?? 0}px`);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    root.dataset.fieldApp = 'true';
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    update();
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    window.addEventListener('pageshow', schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      window.removeEventListener('pageshow', schedule);
      delete root.dataset.fieldApp;
      root.style.removeProperty('--field-viewport-height');
      root.style.removeProperty('--field-viewport-top');
    };
  }, []);
}
