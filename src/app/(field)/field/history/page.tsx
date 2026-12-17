'use client';

import { ActionButton } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import { useEffect, useState, useRef } from 'react';
import { History, ArrowRightLeft, PackageCheck, HandHeart, RefreshCw } from 'lucide-react';
import { useApp } from '@/components/AppContext';
import { kinds, statuses, type FieldResults } from '@/lib/field-history';

const icons = { pickup: PackageCheck, transfer: ArrowRightLeft, delivery: HandHeart };
const dateTime = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  dateStyle: 'medium',
  timeStyle: 'short',
});
const button =
  'min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs text-emerald-800 disabled:opacity-40';

export default function FieldHistory() {
  const section = useRef<HTMLElement>(null);
  const { data, pendingQueueCount } = useApp();
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [revision, reload] = useState(0);
  const actor = data?.activeUser.id;
  const params = new URLSearchParams({ page: String(page) });
  if (kind) params.set('kind', kind);
  if (status) params.set('status', status);
  return (
    <section ref={section} className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold">
          <History className="text-emerald-700" size={20} />
          ประวัติการทำรายการ
        </h2>
        <ActionButton
          isLoading={refreshing}
          loadingText="กำลังโหลด…"
          className={button}
          aria-label="โหลดประวัติใหม่"
          onClick={() => {
            setRefreshing(true);
            reload((n) => n + 1);
          }}
        >
          <RefreshCw size={16} />
        </ActionButton>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
        <label>
          ประเภท
          <select
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(1);
            }}
          >
            <option value="">ทุกประเภท</option>
            {Object.entries(kinds).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          สถานะ
          <select
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">ทุกสถานะ</option>
            {Object.entries(statuses).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pendingQueueCount > 0 && (
        <p className="text-xs text-amber-800">ยังไม่รวม {pendingQueueCount} รายการที่รอส่งจากเครื่องนี้</p>
      )}
      {actor && (
        <Results
          key={[actor, params, revision, pendingQueueCount].join(':')}
          setRefreshing={setRefreshing}
          actor={actor}
          query={params.toString()}
          page={page}
          change={(n) => {
            setPage(n);
            section.current?.closest('.mobile-scroll')?.scrollTo(0, 0);
          }}
        />
      )}
    </section>
  );
}

function Results({
  setRefreshing,
  actor,
  query,
  page,
  change,
}: {
  setRefreshing: (value: boolean) => void;
  actor: string;
  query: string;
  page: number;
  change: (n: number) => void;
}) {
  const [result, setResult] = useState<FieldResults>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const res = await fetch('/api/field/history?' + query, {
          cache: 'no-store',
          headers: { 'x-sfs-actor-id': actor },
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const json = await res.json();
        if (!controller.signal.aborted) {
          setResult(json);
          setError('');
        }
      } catch {
        if (!controller.signal.aborted) setError('โหลดประวัติไม่ได้ กรุณาตรวจสอบการเชื่อมต่อแล้วกดโหลดใหม่');
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }
    void read();
    return () => controller.abort();
  }, [actor, query, setRefreshing]);
  if (error)
    return (
      <p role="alert" className="text-sm text-rose-700">
        {error}
      </p>
    );
  if (!result) return <ListSkeleton variant="history" label="กำลังโหลดประวัติ…" />;
  return (
    <>
      {!result.rows.length && (
        <p role="status" className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">
          ไม่พบรายการตามตัวกรอง
        </p>
      )}
      <ul className="space-y-3">
        {result.rows.map((row) => {
          const Icon = icons[row.kind];
          return (
            <li
              key={row.kind + row.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Icon className="text-emerald-700" size={18} />
                {row.incoming ? 'รับโอน' : kinds[row.kind]}
                <span
                  className={
                    'ml-auto rounded-full px-2 py-1 text-xs ' +
                    (row.status === 'REJECTED'
                      ? 'bg-rose-50 text-rose-800'
                      : row.status === 'NO_GOODS'
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-emerald-50 text-emerald-800')
                  }
                >
                  {statuses[row.status]}
                </span>
              </div>
              <p className="my-2 break-words text-sm">{row.place || 'ไม่ระบุพื้นที่'}</p>
              <div className="flex flex-wrap justify-between gap-1 text-xs text-slate-500">
                <time dateTime={row.occurred_at}>{dateTime.format(new Date(row.occurred_at))}</time>
                <b className="text-slate-700">
                  {row.pieces.toLocaleString('th-TH')} ชิ้น · {row.grams.toLocaleString('th-TH')} กรัม
                </b>
              </div>
            </li>
          );
        })}
      </ul>
      {(page > 1 || result.hasMore) && (
        <div className="flex items-center justify-between text-xs">
          <button className={button} disabled={page === 1} onClick={() => change(page - 1)}>
            ก่อนหน้า
          </button>
          หน้า {page}
          <button className={button} disabled={!result.hasMore} onClick={() => change(page + 1)}>
            ถัดไป
          </button>
        </div>
      )}
    </>
  );
}
