'use client';
import { ActionButton } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import { useState } from 'react';
import Image from 'next/image';
import { useConsole, useConsoleQuery } from './ConsoleContext';
import { DataTable, n, Panel, Status } from './ConsoleUI';
import type { ConsoleTransaction } from '@/lib/console-types';
import { isAdmin } from '@/lib/console-types';
interface Detail {
  transaction: ConsoleTransaction;
  items: {
    id: string;
    product_name: string;
    barcode: string;
    category_id: number;
    quantity_pcs: number;
    weight_per_unit_grams: number;
    total_weight_grams: number;
  }[];
  photos: { url: string; purpose: string }[];
  delivery: {
    community_id: string;
    community_name_snapshot: string;
    vulnerable_people_count: number;
    households_count: number;
    latitude: string | null;
    longitude: string | null;
  } | null;
  audit: {
    id: string;
    actor: string;
    reason: string | null;
    action: string;
    before_data: unknown;
    after_data: unknown;
    created_at: string;
  }[];
}
export function Transactions({ personal = false }: { personal?: boolean }) {
  const c = useConsole();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<ConsoleTransaction | null>(null);
  const [revision, setRevision] = useState(0);
  const params = new URLSearchParams(c.params);
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  params.set('page', String(page));
  if (personal) params.set('mine', 'true');
  params.set('_v', String(revision));
  const q = useConsoleQuery<{ rows: ConsoleTransaction[]; total: number; limit: number }>(
    `/api/console/transactions?${params}`,
  );
  function filter(key: string, value: string) {
    setFilters((v) => ({ ...v, [key]: value }));
    setPage(1);
  }
  return (
    <>
      <Panel
        title={personal ? 'รายการปฏิบัติงานของฉัน' : 'ค้นหาและตรวจสอบธุรกรรม'}
        subtitle="คลิกรายการเพื่อดูข้อมูลสินค้า รูปรับ รูปส่งมอบ และประวัติการแก้ไข"
      >
        <div className="flex flex-wrap gap-3 mb-4">
          <input
            className="console-input"
            aria-label="ค้นหารายการ"
            placeholder="รหัสรายการ / ชื่อ / สาขา / หมายเหตุ"
            value={filters.q ?? ''}
            onChange={(e) => filter('q', e.target.value)}
          />
          <select
            className="console-input"
            aria-label="ประเภทงาน"
            onChange={(e) => filter('kind', e.target.value)}
          >
            <option value="">ทุกประเภท</option>
            <option value="pickup">รับเข้า</option>
            <option value="transfer">โอน</option>
            <option value="delivery">ส่งมอบ</option>
          </select>
          <select
            className="console-input"
            aria-label="สถานะรายการ"
            onChange={(e) => filter('status', e.target.value)}
          >
            <option value="">ทุกสถานะ</option>
            {['NO_GOODS', 'RECEIVED', 'REJECTED', 'TRANSFERRED', 'DELIVERED'].map((s) => (
              <option value={s} key={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            className="console-input"
            type="date"
            aria-label="เริ่มวันที่"
            value={filters.start ?? c.params.get('start') ?? ''}
            onChange={(e) => filter('start', e.target.value)}
          />
          <input
            className="console-input"
            type="date"
            aria-label="ถึงวันที่"
            value={filters.end ?? c.params.get('end') ?? ''}
            onChange={(e) => filter('end', e.target.value)}
          />
          <select
            className="console-input max-w-60"
            aria-label="สาขา"
            onChange={(e) => filter('branchId', e.target.value)}
          >
            <option value="">ทุกสาขา</option>
            {c.meta?.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.branch_name}
              </option>
            ))}
          </select>
          {!personal && (
            <>
              <select
                className="console-input"
                aria-label="ผู้ทำรายการ"
                onChange={(e) => filter('actorId', e.target.value)}
              >
                <option value="">ผู้ทำรายการทั้งหมด</option>
                {c.meta?.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
              <select
                className="console-input"
                aria-label="ผู้รับโอน"
                onChange={(e) => filter('targetId', e.target.value)}
              >
                <option value="">ผู้รับโอนทั้งหมด</option>
                {c.meta?.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        {q.error && (
          <p role="alert" className="text-rose-700 text-xs">
            {q.error}
          </p>
        )}
        <DataTable
          rows={q.data?.rows ?? []}
          onRow={setSelected}
          columns={[
            { label: 'วันที่', key: 'day' },
            {
              label: 'รายการ',
              render: (r) => (
                <>
                  <p className="font-medium">
                    {{ pickup: 'รับเข้า', transfer: 'โอนต่อ', delivery: 'ส่งมอบ' }[r.kind]}
                  </p>
                  <p className="text-[9px] text-slate-400 max-w-36 truncate">{r.code}</p>
                </>
              ),
            },
            { label: 'สาขา', key: 'branch_names' },
            { label: 'ผู้ทำรายการ', key: 'actor_name' },
            { label: 'ผู้รับโอน', key: 'target_name' },
            { label: 'จำนวน (ชิ้น)', render: (r) => n(r.pieces) },
            { label: 'น้ำหนัก (กก.)', render: (r) => n(Number(r.grams) / 1000, 3) },
            { label: 'สถานะ', render: (r) => <Status value={r.status} /> },
          ]}
          loading={q.loading}
          empty={'ไม่พบรายการตามตัวกรอง'}
        />
        <div className="flex justify-between items-center mt-4 text-xs">
          <span>
            {n(q.data?.total)} รายการ · หน้า {page}
          </span>
          <div className="flex gap-2">
            <button
              className="console-secondary"
              disabled={page === 1 || q.loading}
              onClick={() => setPage((p) => p - 1)}
            >
              ก่อนหน้า
            </button>
            <button
              className="console-secondary"
              disabled={q.loading || page * (q.data?.limit ?? 50) >= (q.data?.total ?? 0)}
              onClick={() => setPage((p) => p + 1)}
            >
              ถัดไป
            </button>
          </div>
        </div>
      </Panel>
      {selected && (
        <EvidenceDrawer
          key={`${selected.id}-${revision}`}
          selected={selected}
          onClose={() => setSelected(null)}
          onSaved={() => setRevision((v) => v + 1)}
          editable={!personal && isAdmin(c.user)}
        />
      )}
    </>
  );
}
function EvidenceDrawer({
  selected,
  onClose,
  onSaved,
  editable,
}: {
  selected: ConsoleTransaction;
  onClose: () => void;
  onSaved: () => void;
  editable: boolean;
}) {
  const c = useConsole();
  const q = useConsoleQuery<Detail>(`/api/console/transactions/${selected.kind}/${selected.id}`);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const d = q.data;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 flex justify-end">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="evidence-title"
        className="w-full max-w-[1050px] bg-white h-full overflow-auto shadow-2xl"
      >
        <div className="sticky top-0 z-10 bg-white border-b p-5 flex justify-between items-center">
          <div>
            <h2 id="evidence-title" className="font-semibold">
              รายละเอียดและหลักฐาน
            </h2>
            <p className="text-[10px] text-slate-400 mt-1">{selected.code}</p>
          </div>
          <div className="flex gap-3">
            {editable && d && (
              <button className="console-secondary" onClick={() => setEditing((v) => !v)}>
                {editing ? 'ยกเลิกการแก้ไข' : 'แก้ไขรายการ'}
              </button>
            )}
            <button className="console-secondary" aria-label="ปิดรายละเอียด" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>
        {q.error && <p className="p-5 text-rose-700">{q.error}</p>}
        {q.loading && <ListSkeleton variant="items" />}
        {d && !q.loading && (
          <div className="p-6 space-y-6">
            <div className="grid md:grid-cols-2 gap-5">
              {['pickup', 'delivery'].map((purpose) => (
                <div key={purpose}>
                  <h3 className="text-sm font-semibold mb-3">
                    {purpose === 'pickup' ? 'รูปรับอาหาร' : 'รูปส่งมอบ'}
                  </h3>
                  <div className="space-y-3">
                    {d.photos
                      .filter((p) => p.purpose === purpose)
                      .map((p) => (
                        <a key={p.url} href={p.url} target="_blank" rel="noreferrer">
                          <Image
                            unoptimized
                            src={p.url}
                            alt={purpose === 'pickup' ? 'หลักฐานรับอาหาร' : 'หลักฐานส่งมอบ'}
                            width={600}
                            height={400}
                            className="rounded-xl w-full h-56 object-contain bg-slate-100 border"
                          />
                        </a>
                      ))}
                    {!d.photos.some((p) => p.purpose === purpose) && (
                      <p className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-400">
                        ไม่มีหลักฐานประเภทนี้ในรายการ
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                setBusy(true);
                setError('');
                const f = new FormData(e.currentTarget);
                const payload = {
                  kind: selected.kind,
                  id: selected.id,
                  expectedRevision: d.transaction.revision,
                  reason: String(f.get('reason')),
                  note: String(f.get('note') ?? d.transaction.note),
                  items: d.items.map((i) => ({
                    id: i.id,
                    quantity: Number(f.get(`q-${i.id}`)),
                    weight: Number(f.get(`w-${i.id}`)),
                  })),
                  ...(d.delivery
                    ? {
                        communityId: String(f.get('communityId')),
                        people: Number(f.get('people')),
                        households: Number(f.get('households')),
                      }
                    : {}),
                };
                try {
                  const r = await fetch('/api/console/adjustments', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-sfs-actor-id': c.user.id },
                    body: JSON.stringify(payload),
                  });
                  const body = await r.json();
                  if (!r.ok) throw new Error(body.error);
                  c.setNotice('แก้ไขข้อมูลและบันทึก Audit Log แล้ว');
                  onSaved();
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-5"
            >
              <DataTable
                rows={d.items}
                columns={[
                  { label: 'สินค้า', key: 'product_name' },
                  { label: 'หมวด (1–7)', key: 'category_id' },
                  {
                    label: 'จำนวน',
                    render: (i) =>
                      editing ? (
                        <input
                          className="console-input w-24"
                          type="number"
                          min={1}
                          name={`q-${i.id}`}
                          defaultValue={i.quantity_pcs}
                        />
                      ) : (
                        n(i.quantity_pcs)
                      ),
                  },
                  {
                    label: 'กรัม/ชิ้น',
                    render: (i) =>
                      editing ? (
                        <input
                          className="console-input w-24"
                          type="number"
                          min={1}
                          max={50000}
                          readOnly={selected.kind === 'transfer'}
                          name={`w-${i.id}`}
                          defaultValue={i.weight_per_unit_grams}
                        />
                      ) : (
                        n(i.weight_per_unit_grams)
                      ),
                  },
                  { label: 'รวม (กรัม)', render: (i) => n(i.total_weight_grams) },
                ]}
              />
              {d.delivery && (
                <div className="bg-slate-50 rounded-xl p-4 text-xs space-y-3">
                  {editing ? (
                    <>
                      <label>
                        พื้นที่ส่งมอบ
                        <select
                          className="console-input w-full mt-1"
                          name="communityId"
                          defaultValue={d.delivery.community_id}
                        >
                          {c.meta?.communities
                            .filter((v) => v.is_active)
                            .map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.full_label}
                              </option>
                            ))}
                        </select>
                      </label>
                      <div className="flex gap-3">
                        <label>
                          จำนวนคน
                          <input
                            className="console-input block w-28"
                            name="people"
                            type="number"
                            min={1}
                            defaultValue={d.delivery.vulnerable_people_count}
                          />
                        </label>
                        <label>
                          ครัวเรือน
                          <input
                            className="console-input block w-28"
                            name="households"
                            type="number"
                            min={1}
                            defaultValue={d.delivery.households_count}
                          />
                        </label>
                      </div>
                    </>
                  ) : (
                    <>
                      <p>{d.delivery.community_name_snapshot}</p>
                      <p>
                        {n(d.delivery.vulnerable_people_count)} คน · {n(d.delivery.households_count)}{' '}
                        ครัวเรือน
                      </p>
                      <p>
                        พิกัด:{' '}
                        {d.delivery.latitude && d.delivery.longitude
                          ? `${d.delivery.latitude}, ${d.delivery.longitude}`
                          : 'ยังไม่มีพิกัดในทะเบียนพื้นที่'}
                      </p>
                    </>
                  )}
                </div>
              )}
              {editing && (
                <>
                  <label className="block text-xs">
                    หมายเหตุ
                    <textarea
                      className="console-input block w-full mt-1"
                      name="note"
                      defaultValue={d.transaction.note}
                    />
                  </label>
                  <label className="block text-xs">
                    เหตุผลการแก้ไข (บังคับ)
                    <textarea
                      required
                      minLength={8}
                      maxLength={500}
                      className="console-input block w-full mt-1"
                      name="reason"
                    />
                  </label>
                  <p className="text-[10px] text-slate-500">
                    รับเข้าแก้ยอดได้ก่อนมีการเคลื่อนไหว · โอนแก้จำนวนได้ก่อนปลายทางนำไปใช้ ·
                    ส่งมอบแก้จำนวนตามสต็อกที่ยังเหลือ
                  </p>
                  {error && (
                    <p role="alert" className="text-rose-700 text-xs">
                      {error}
                    </p>
                  )}
                  <ActionButton type="submit" isLoading={busy} className="console-primary" disabled={busy}>
                    ยืนยันแก้ไขและบันทึกประวัติ
                  </ActionButton>
                </>
              )}
            </form>
            <div>
              <h3 className="text-sm font-semibold mb-3">Audit Trail</h3>
              {d.audit.map((a) => (
                <details key={a.id} className="border rounded-xl p-3 mb-2 text-xs">
                  <summary className="cursor-pointer">
                    {new Date(a.created_at).toLocaleString('th-TH')} · {a.actor} · {a.reason ?? a.action}
                  </summary>
                  <div className="grid md:grid-cols-2 gap-3 mt-3">
                    <pre className="bg-slate-50 p-3 overflow-auto text-[10px]">
                      ก่อนแก้ไข{JSON.stringify(a.before_data, null, 2)}
                    </pre>
                    <pre className="bg-emerald-50 p-3 overflow-auto text-[10px]">
                      หลังแก้ไข{JSON.stringify(a.after_data, null, 2)}
                    </pre>
                  </div>
                </details>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
