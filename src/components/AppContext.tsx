/* eslint-disable @next/next/no-location-assign-relative-destination -- Auth transitions require a full document reload to discard prefetched private state. */
'use client';
import { clientId } from '@/lib/client-id.mjs';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  BranchItem,
  CategoryCode,
  DailyActivity,
  CommunityItem,
  ProductMaster,
  StockItemView,
  UserProfile,
} from '@/lib/types';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'warning' | 'error';
}

interface QueuedMutation {
  id: string;
  url: string;
  body: unknown;
  label: string;
}

export interface Shop {
  branch_code:string; branch_name:string; branch_phone:string|null;
  staff:{id:string;staff_name:string;staff_phone:string;is_active:boolean;sort_order:number}[];
  history:{id:string;mode:string;revision:number;items:{productId:string;quantityPcs:number;name:string}[];total_pcs:number;today:boolean;stamp:string;staff_id:string;staff_name:string;photo_url:string;note:string|null;rejected:number|null;status:'READY_FOR_PICKUP'|'PICKED_UP'|'RETURNED_REJECTED'}[];
}
interface BootstrapData {
  shop?:Shop;
  mode: 'postgresql' | 'demo';
  activeUser: UserProfile;
  users: UserProfile[];
  stockCounts: Record<string, number>;
  products: ProductMaster[];
  branches: BranchItem[];
  communities: CommunityItem[];
  myStock: StockItemView[];
  today: DailyActivity;
}

interface AppContextValue {
  data: BootstrapData | null;
  loading: boolean;
  toasts: ToastMessage[];
  pendingQueueCount: number;
  isOnline: boolean;
  showToast: (message: string, type?: 'success' | 'warning' | 'error') => void;
  refresh: () => Promise<void>;
  retryQueue: () => Promise<void>;
  createNewProduct: (input: {
    imageId?:string|null;
    barcode: string;
    name: string;
    categoryCode: CategoryCode;
    weightGrams: number;
  }) => Promise<ProductMaster | null>;
  submitWithQueue: (url: string, body: unknown, label: string) => Promise<{ ok: boolean; queued?: boolean; data?: Record<string, unknown>; error?: string }>;
}

const AppContext = createContext<AppContextValue | null>(null);


export function playBeepSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1850, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

export function AppProvider({ children, userId, endpoint='/api/bootstrap' }: { endpoint?:string; children: React.ReactNode; userId: string }) {
  const QUEUE_KEY = `sfs_offline_retry_queue_v2_${userId}`;
  const flushing = useRef(false);
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);

  const showToast = useCallback((message: string, type: 'success' | 'warning' | 'error' = 'success') => {
    const id = clientId();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(endpoint, { cache: 'no-store', headers:{'x-sfs-actor-id':userId} });
      if (res.status === 401) { window.location.href = '/login'; return; }
      if (!res.ok) throw new Error('โหลดข้อมูลไม่สำเร็จ');
      const json: BootstrapData = await res.json();
      setData(json);
    } catch {
      showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast,endpoint,userId]);

  const flushQueue = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      if (!raw) return;
      const queue: QueuedMutation[] = JSON.parse(raw);
      if (queue.length === 0) return;

      const remaining: QueuedMutation[] = [];
      for (const item of queue) {
        try {
          const res = await fetch(item.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-sfs-actor-id': userId },
            body: JSON.stringify(item.body),
          });
          if (!res.ok) {
            remaining.push(item);
          }
        } catch {
          remaining.push(item);
        }
      }

      localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
      setPendingQueueCount(remaining.length);
      if (remaining.length < queue.length) {
        showToast(`ส่งข้อมูลค้างส่งสำเร็จ ${queue.length - remaining.length} รายการ`, 'success');
        await refresh();
      }
      if (remaining.length > 0) showToast(`มี ${remaining.length} รายการที่ยังส่งไม่สำเร็จ กรุณาตรวจข้อมูลหรือเข้าสู่ระบบใหม่`, 'warning');
    } catch {
      showToast('อ่านคิวรอส่งไม่ได้ กรุณาตรวจพื้นที่จัดเก็บของเบราว์เซอร์', 'error');
    } finally { flushing.current = false; }
  }, [QUEUE_KEY, userId, refresh, showToast]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch(endpoint, { cache: 'no-store', headers:{'x-sfs-actor-id':userId} });
        if (res.status === 401) { window.location.href = '/login'; return; }
        if (!res.ok) throw new Error('โหลดข้อมูลไม่สำเร็จ');
        const json: BootstrapData = await res.json();
        if (active) setData(json);
      } catch {
        if (active) showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error');
      } finally {
        if (active) setLoading(false);
      }

      if (active) {
        setIsOnline(navigator.onLine);
        try {
          const raw = localStorage.getItem(QUEUE_KEY);
          if (raw) setPendingQueueCount((JSON.parse(raw) as QueuedMutation[]).length);
        } catch {
          // ignore
        }
      }
    }

    void init();

    const handleOnline = () => {
      setIsOnline(true);
      void flushQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [QUEUE_KEY, flushQueue, showToast,endpoint,userId]);

  const createNewProduct = useCallback(
    async (input: { imageId?:string|null; barcode: string; name: string; categoryCode: CategoryCode; weightGrams: number }) => {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sfs-actor-id': userId },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        showToast('บันทึกสินค้าใหม่ไม่สำเร็จ', 'error');
        return null;
      }
      const json = await res.json();
      const product = json.product as ProductMaster;
      setData(current => current ? { ...current, products: [product, ...current.products.filter(p => p.id !== product.id)] } : current);
      showToast(`บันทึก "${input.name}" ลงฐานข้อมูลกลางเรียบร้อย!`, 'success');
      return json.product as ProductMaster;
    },
    [userId, showToast]
  );

  const submitWithQueue = useCallback(
    async (url: string, body: unknown, label: string) => {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-sfs-actor-id': userId },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (res.status === 401) { window.location.href = '/login'; return { ok: false, error: 'กรุณาเข้าสู่ระบบใหม่' }; }
        if (!res.ok) {
          return { ok: false, error: typeof json.error === 'string' ? json.error : 'เกิดข้อผิดพลาดในการบันทึก' };
        }
        await refresh();
        return { ok: true, data: json };
      } catch {
        // Network failure -> enqueue in Offline Retry Queue
        const raw = localStorage.getItem(QUEUE_KEY);
        const queue: QueuedMutation[] = raw ? JSON.parse(raw) : [];
        queue.push({ id: clientId(), url, body, label });
        localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
        setPendingQueueCount(queue.length);
        showToast(`ออฟไลน์: บันทึก "${label}" ลงคิวรอส่งอัตโนมัติแล้ว`, 'warning');
        return { ok: true, queued: true };
      }
    },
    [QUEUE_KEY, userId, refresh, showToast]
  );

  return (
    <AppContext.Provider
      value={{
        data,
        loading,
        toasts,
        pendingQueueCount,
        isOnline,
        showToast,
        refresh,
        retryQueue: flushQueue,
        createNewProduct,
        submitWithQueue,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
