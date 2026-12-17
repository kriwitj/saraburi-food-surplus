'use client';

import { useEffect, useRef, useState } from 'react';
import { ActionButton } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import { DataTable, Panel } from './ConsoleUI';
import { useConsole, useConsoleQuery } from './ConsoleContext';

const kinds = ['AUDIT', 'ACTIVITY', 'SECURITY'] as const;
const styles = {
  AUDIT: 'bg-violet-100 text-violet-900',
  ACTIVITY: 'bg-emerald-100 text-emerald-900',
  SECURITY: 'bg-amber-100 text-amber-950',
};
const thaiTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});
const input = 'console-input block w-full mt-1';

interface MonitorRow {
  id: string;
  category: (typeof kinds)[number];
  action: string;
  created_at: string;
  actor_name: string | null;
  actor_id: string | null;
  district_name: string | null;
  branch_names: string[];
  entity_type: string | null;
  entity_id: string | null;
}

interface Detail extends MonitorRow {
  before_data: unknown;
  after_data: unknown;
  details: unknown;
  reason: string | null;
  idempotency_key: string | null;
  ip_address: string | null;
  user_agent: string | null;
}

function thailandMinute(date: Date) {
  return new Date(date.valueOf() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
}
function fields(value: unknown): Record<string, unknown> {
  if (value == null) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  return { ข้อมูล: value };
}
function display(value: unknown) {
  return value == null ? '—' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

function MonitorDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const q = useConsoleQuery<{ rows: Detail[] }>(`/api/admin/logs?id=${id}`);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const item = q.data?.rows[0];
  const before = fields(item?.before_data);
  const after = fields(item?.after_data);
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  return (
    <dialog
      ref={ref}
      aria-labelledby="monitor-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[88dvh] w-[min(94%,64rem)] rounded-2xl p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white p-4">
        <h2 id="monitor-detail-title" className="font-semibold">
          รายละเอียดเหตุการณ์
        </h2>
        <button type="button" onClick={onClose} className="console-secondary">
          ปิด
        </button>
      </div>
      <div className="space-y-4 p-4 text-sm">
        {q.loading && <ListSkeleton variant="items" />}
        {q.error && (
          <p role="alert" className="text-rose-700">
            {q.error}
          </p>
        )}
        {item && (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 break-all">
              {[
                ['ประเภทและเหตุการณ์', item.category + ' / ' + item.action],
                ['เวลา', thaiTime.format(new Date(item.created_at))],
                ['ผู้กระทำ', item.actor_name ?? item.actor_id],
                ['อำเภอและสาขา', [item.district_name, ...item.branch_names].filter(Boolean).join(' · ')],
                ['Entity', [item.entity_type, item.entity_id].filter(Boolean).join(' · ')],
                ['Idempotency key', item.idempotency_key],
                ['เหตุผล', item.reason],
                ...(item.category === 'SECURITY'
                  ? [
                      ['IP', item.ip_address],
                      ['User agent', item.user_agent],
                    ]
                  : []),
              ].map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="font-semibold">{label}</dt>
                  <dd>{value || '—'}</dd>
                </div>
              ))}
            </dl>
            {item.details != null && (
              <pre className="whitespace-pre-wrap break-all rounded-lg bg-slate-50 p-3 text-xs">
                {display(item.details)}
              </pre>
            )}
            {!!keys.length && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      <th scope="col" className="w-1/4 p-2">
                        ฟิลด์
                      </th>
                      <th scope="col" className="p-2">
                        ก่อน
                      </th>
                      <th scope="col" className="p-2">
                        หลัง
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {keys.map((key) => {
                      const previous = display(before[key]),
                        next = display(after[key]);
                      return (
                        <tr key={key} className={previous !== next ? 'bg-emerald-50' : 'bg-white'}>
                          <th scope="row" className="break-all border-t p-2 align-top">
                            {key}
                          </th>
                          <td className="whitespace-pre-wrap break-all border-t p-2 align-top">{previous}</td>
                          <td className="whitespace-pre-wrap break-all border-t p-2 align-top">{next}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}

export function AdminMonitor() {
  const { user, meta } = useConsole();
  const [dates] = useState(() => {
    const end = new Date();
    return { from: thailandMinute(new Date(end.valueOf() - 7 * 86400000)), to: thailandMinute(end).slice(0,10)+'T23:59' };
  });
  const [query, setQuery] = useState(() => new URLSearchParams(dates).toString());
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [exportError, setExportError] = useState('');
  const [district, setDistrict] = useState(
    user.role === 'DISTRICT_ADMIN' ? String(user.districtId ?? '') : '',
  );
  const q = useConsoleQuery<{ rows: MonitorRow[]; hasMore: boolean }>(
    `/api/admin/logs?${query}&page=${page}`,
  );
  const visibleDistricts = (meta?.districts ?? []).filter(
    (d) => user.role === 'PROVINCE_ADMIN' || d.id === user.districtId,
  );
  const branchOptions = (meta?.branches ?? []).filter((b) => !district || String(b.district_id) === district);
  async function download() {
    setExportError('');
    try {
      const response = await fetch(`/api/admin/logs?${query}&format=csv`);
      if (!response.ok) throw new Error((await response.json()).error ?? 'ส่งออกไม่สำเร็จ');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'admin-monitor.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'ส่งออกไม่สำเร็จ');
    }
  }
  return (
    <Panel
      title="บันทึกเหตุการณ์ระบบ"
      subtitle="เวลาไทย · ส่งออกตามตัวกรองที่ใช้ได้สูงสุด 31 วันและ 5,000 รายการ"
    >
      <form
        className="mb-5 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const filter = new URLSearchParams();
          for (const [key, value] of new FormData(event.currentTarget))
            if (typeof value === 'string' && value.trim()) filter.set(key, value.trim());
          const applied = filter.toString();
          setPage(1);
          setExportError('');
          if (applied === query && page === 1) q.reload();
          else setQuery(applied);
        }}
      >
        <div className="grid gap-3 text-xs sm:grid-cols-2 xl:grid-cols-4">
          <label>
            ประเภท
            <select name="category" aria-label="ประเภท" className={input}>
              <option value="">ทั้งหมด</option>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            เหตุการณ์
            <input
              name="action"
              className={input}
              list="monitor-actions"
              placeholder="เช่น LOGIN_FAILED"
              maxLength={60}
            />
          </label>
          <datalist id="monitor-actions">
            {[
              'CREATE_PICKUP',
              'RECORD_NO_GOODS',
              'STORE_DECLARE',
              'TRANSFER_STOCK',
              'DELIVER_CHECKOUT',
              'ADMIN_PRODUCT',
              'ADMIN_MERGE',
              'ADMIN_BRANCH',
              'STORE_STAFF',
              'LOGIN_SUCCESS',
              'LOGIN_FAILED',
              'LOGOUT',
              'SESSION_REVOKED',
              'ACCESS_DENIED',
              'UPLOAD_REJECTED',
              'LOG_EXPORT',
            ].map((action) => (
              <option key={action} value={action} />
            ))}
          </datalist>
          <label>
            ตั้งแต่
            <input type="datetime-local" name="from" defaultValue={dates.from} className={input} />
          </label>
          <label>
            ถึง
            <input type="datetime-local" name="to" defaultValue={dates.to} className={input} />
          </label>
          <label>
            อำเภอ
            <select
              name="districtId"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              disabled={user.role === 'DISTRICT_ADMIN'}
              className={input}
            >
              <option value="">ทุกอำเภอในสิทธิ์</option>
              {visibleDistricts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name_th}
                </option>
              ))}
            </select>
          </label>
          <label>
            สาขา
            <select key={district} name="branchId" className={input}>
              <option value="">ทุกสาขาในสิทธิ์</option>
              {branchOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.branch_code} · {b.branch_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            ผู้กระทำ
            <select name="actorId" className={input}>
              <option value="">ทุกบัญชีในสิทธิ์</option>
              {(meta?.users ?? [])
                .filter((u) => user.role === 'PROVINCE_ADMIN' || u.district_id === user.districtId)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            ค้นหา Entity ID หรือรายละเอียด
            <input name="q" maxLength={150} className={input} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionButton
            type="submit"
            className="console-primary"
            isLoading={q.loading}
            loadingText="กำลังค้นหา…"
          >
            ค้นหา
          </ActionButton>
          <ActionButton
            className="console-secondary"
            disabled={q.loading || !!q.error}
            action={download}
            loadingText="กำลังส่งออก…"
          >
            Export CSV
          </ActionButton>
        </div>
      </form>
      {(q.error || exportError) && (
        <p role="alert" className="mb-3 text-xs text-rose-700">
          {q.error || exportError}
        </p>
      )}
      {!q.error && (
        <DataTable
          rows={q.data?.rows ?? []}
          loading={q.loading}
          empty="ไม่พบเหตุการณ์ตามตัวกรอง"
          columns={[
            { label: 'เวลาไทย', render: (r) => thaiTime.format(new Date(r.created_at)) },
            {
              label: 'ประเภท',
              render: (r) => (
                <span className={`rounded-full px-2 py-1 font-semibold ${styles[r.category]}`}>
                  {r.category}
                </span>
              ),
            },
            { label: 'เหตุการณ์', key: 'action' },
            { label: 'ผู้กระทำ', key: 'actor_name' },
            {
              label: 'อำเภอ / สาขา',
              render: (r) => [r.district_name, ...r.branch_names].filter(Boolean).join(' · ') || '—',
            },
            {
              label: 'Entity',
              render: (r) => (
                <span title={r.entity_id ?? undefined}>
                  {r.entity_type ?? '—'}
                  {r.entity_id && (
                    <small className="block max-w-40 truncate text-slate-500">{r.entity_id}</small>
                  )}
                </span>
              ),
            },
            {
              label: 'รายละเอียด',
              render: (r) => (
                <button type="button" className="console-secondary" onClick={() => setSelected(r.id)}>
                  เปิด
                </button>
              ),
            },
          ]}
        />
      )}
      <div className="mt-4 flex items-center justify-between gap-3 text-xs">
        <span>หน้า {page}</span>
        <div className="flex gap-2">
          <button
            type="button"
            className="console-secondary"
            disabled={page === 1 || q.loading}
            onClick={() => setPage((p) => p - 1)}
          >
            ก่อนหน้า
          </button>
          <button
            type="button"
            className="console-secondary"
            disabled={!q.data?.hasMore || q.loading}
            onClick={() => setPage((p) => p + 1)}
          >
            ถัดไป
          </button>
        </div>
      </div>
      {selected && <MonitorDetail key={selected} id={selected} onClose={() => setSelected(null)} />}
    </Panel>
  );
}
