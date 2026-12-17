'use client';
import { DeclarationPicker } from '@/components/DeclarationPicker';
import { ActionButton } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import { ProductImage } from '@/components/ProductImage';
import { clientId } from '@/lib/client-id.mjs';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/AppContext';
import { PhotoUpload } from '@/components/PhotoUpload';
import { NewProductModal } from '@/components/NewProductModal';
import { CATEGORIES, type ProductMaster } from '@/lib/types';
import { useConsole } from './ConsoleContext';
import { DataTable, n, Panel } from './ConsoleUI';
interface Entry {
  id: string;
  product: ProductMaster;
  quantity: number;
  weight: number;
  expiry: string;
}
export function BatchReceive() {
  const app = useApp();
  const c = useConsole();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [barcode, setBarcode] = useState('');
  const [search, setSearch] = useState('');
  const scanner = useRef<HTMLInputElement>(null);
  const [branch, setBranch] = useState('');
  const [noGoods, setNoGoods] = useState(false);
  const [checks, setChecks] = useState([false, false, false, false]);
  const [photo, setPhoto] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [newCode, setNewCode] = useState<string | null>(null);
  const requestKey = useRef<string | null>(null);
  const products = app.data?.products ?? [];
  const [noticeId, setNoticeId] = useState('');
  const [reviewedNotice, setReviewedNotice] = useState<{ id?: string; revision?: number }>();
  const branchData = app.data?.branches.find((b) => b.id === branch);
  const pending = branchData?.pending ?? [];
  const ready = pending.find((d) => d.id === noticeId) ?? branchData?.ready;
  if (app.loading) return <ListSkeleton variant="table" />;
  function loadDeclaration() {
    const lines: Entry[] = [];
    for (const item of ready?.items ?? []) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) {
        c.setNotice('ข้อมูลสินค้าเปลี่ยน กรุณาโหลดใหม่');
        return;
      }
      lines.push({
        id: clientId(),
        product,
        quantity: item.quantityPcs,
        weight: product.weightGrams,
        expiry: '',
      });
    }
    setReviewedNotice({ id: ready?.id, revision: ready?.revision });
    setEntries(lines);
  }
  function add(p: ProductMaster) {
    if (!entries.length) setReviewedNotice({ id: ready?.id, revision: ready?.revision });
    setEntries((rows) => {
      const old = rows.find((r) => r.product.id === p.id);
      return old
        ? rows.map((r) => (r.id === old.id ? { ...r, quantity: r.quantity + 1 } : r))
        : [...rows, { id: clientId(), product: p, quantity: 1, weight: p.weightGrams, expiry: '' }];
    });
    setBarcode('');
    setSearch('');
    scanner.current?.focus();
  }
  function scan() {
    const p = products.find((p) => p.barcode === barcode.trim() || p.aliases?.includes(barcode.trim()));
    if (p) add(p);
    else if (barcode.trim()) setNewCode(barcode.trim());
  }
  const pieces = entries.reduce((s, r) => s + r.quantity, 0);
  const grams = entries.reduce((s, r) => s + r.quantity * r.weight, 0);
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-semibold">รับอาหารเข้าคลังของฉัน</h2>
          <p className="text-xs text-slate-500 mt-1">ยิงบาร์โค้ดแล้ว Enter เพื่อเพิ่มสินค้าได้ต่อเนื่อง</p>
        </div>
        <Link className="console-secondary" href="/operations/stock">
          ดูสต็อกของฉัน
        </Link>
      </div>
      <div className="grid xl:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-6">
          <Panel title="1. สาขาและการตรวจคุณภาพ">
            <div className="grid md:grid-cols-2 gap-4">
              <label className="text-xs">
                สาขา 7-Eleven
                <select
                  aria-label="สาขา 7-Eleven"
                  className="console-input w-full mt-1"
                  value={branch}
                  onChange={(e) => {
                    setBranch(e.target.value);
                    setNoticeId('');
                    setReviewedNotice(undefined);
                    if (branch) setEntries([]);
                    requestKey.current = null;
                  }}
                >
                  <option value="">เลือกสาขาที่เข้ารับ</option>
                  {app.data?.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.displayName}
                      {b.ready ? ' · รอรับ ' + b.ready.total + ' ชิ้น' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs flex items-center gap-2">
                <input type="checkbox" checked={noGoods} onChange={(e) => setNoGoods(e.target.checked)} />
                วันนี้ไม่มีสินค้า
              </label>
            </div>
            {!noGoods && (
              <DeclarationPicker
                pending={pending}
                value={ready?.id ?? ''}
                onChange={(id) => {
                  setNoticeId(id);
                  setReviewedNotice(undefined);
                  setEntries([]);
                  requestKey.current = null;
                }}
              />
            )}
            {ready && !noGoods && (
              <div className="mt-3 bg-emerald-50 rounded-xl p-3 text-sm space-y-2">
                <p>
                  ร้านแจ้ง {ready.total} ชิ้น · {ready.contact} {ready.phone} ·{' '}
                  <a className="underline" href={ready.photoUrl} target="_blank" rel="noreferrer">
                    ดูรูปจากร้าน
                  </a>
                </p>
                {ready.mode === 'ITEMIZED' ? (
                  <>
                    <p>รายการที่ไม่ได้รับจะบันทึกเป็นสินค้าส่งคืน</p>
                    <ActionButton
                      loadingText="กำลังดึงสินค้า…"
                      className="console-secondary"
                      action={async () => loadDeclaration()}
                    >
                      แทนที่ตะกร้าด้วยรายการจากร้าน
                    </ActionButton>
                  </>
                ) : (
                  <p>กรุณาสแกนสินค้าแยกรายการ</p>
                )}
              </div>
            )}
            {!noGoods && (
              <div className="grid md:grid-cols-3 gap-3 mt-4">
                {[
                  'บรรจุภัณฑ์สมบูรณ์',
                  'ไม่หมดอายุ / ผ่านเกณฑ์ฉลาก',
                  'เก็บรักษาเหมาะสม',
                  'รับทราบว่าห้ามส่งต่ออาหารไม่ผ่านเกณฑ์หรือหมดอายุ',
                ].map((label, i) => (
                  <label key={label} className="text-xs border border-slate-200 rounded-lg p-3 flex gap-2">
                    <input
                      type="checkbox"
                      checked={checks[i]}
                      onChange={(e) => setChecks((v) => v.map((b, j) => (j === i ? e.target.checked : b)))}
                    />
                    {label}
                  </label>
                ))}
              </div>
            )}
          </Panel>
          {!noGoods && (
            <Panel title="2. เพิ่มรายการอาหาร" subtitle="รองรับ USB Barcode Scanner และการค้นหาชื่อสินค้า">
              <div className="flex gap-3">
                <input
                  ref={scanner}
                  className="console-input flex-1"
                  aria-label="ยิงบาร์โค้ด"
                  placeholder="คลิกช่องนี้แล้วใช้เครื่องยิงบาร์โค้ด"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      scan();
                    }
                  }}
                />
                <button className="console-primary" onClick={scan}>
                  เพิ่มสินค้า
                </button>
              </div>
              <div className="mt-3 relative">
                <input
                  className="console-input w-full"
                  aria-label="ค้นหาสินค้า"
                  placeholder="หรือค้นหาชื่อสินค้า..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <div className="absolute bg-white shadow-lg z-20 max-h-56 overflow-auto w-full border rounded-lg">
                    {products
                      .filter((p) => p.name.includes(search) || p.barcode.includes(search))
                      .slice(0, 15)
                      .map((p) => (
                        <button
                          key={p.id}
                          className="block w-full text-left text-xs p-3 hover:bg-emerald-50"
                          onClick={() => add(p)}
                        >
                          {p.name} · {p.barcode} · {p.weightGrams} กรัม
                        </button>
                      ))}
                  </div>
                )}
              </div>
              <div className="mt-5">
                <DataTable
                  rows={entries}
                  columns={[
                    {
                      label: 'รูปสินค้า',
                      render: (r) => <ProductImage imageId={r.product.imageId} name={r.product.name} />,
                    },
                    {
                      label: 'สินค้า',
                      render: (r) => (
                        <>
                          <strong>{r.product.name}</strong>
                          <p className="text-slate-400 text-[10px] mt-1">{r.product.barcode}</p>
                        </>
                      ),
                    },
                    {
                      label: 'หมวด',
                      render: (r) => CATEGORIES.find((c) => c.id === r.product.categoryId)?.short,
                    },
                    {
                      label: 'จำนวน (ชิ้น)',
                      render: (r) => (
                        <input
                          aria-label={`จำนวน ${r.product.name}`}
                          type="number"
                          min={1}
                          className="console-input w-20"
                          value={r.quantity}
                          onChange={(e) =>
                            setEntries((v) =>
                              v.map((i) =>
                                i.id === r.id ? { ...i, quantity: Math.max(1, Number(e.target.value)) } : i,
                              ),
                            )
                          }
                        />
                      ),
                    },
                    {
                      label: 'กรัม/ชิ้น',
                      render: (r) => (
                        <input
                          aria-label={`น้ำหนัก ${r.product.name}`}
                          type="number"
                          min={1}
                          max={50000}
                          className="console-input w-24"
                          value={r.weight}
                          onChange={(e) =>
                            setEntries((v) =>
                              v.map((i) =>
                                i.id === r.id ? { ...i, weight: Math.max(1, Number(e.target.value)) } : i,
                              ),
                            )
                          }
                        />
                      ),
                    },
                    {
                      label: 'หมดอายุ',
                      render: (r) => (
                        <input
                          aria-label={`วันหมดอายุ ${r.product.name}`}
                          type="date"
                          className="console-input"
                          value={r.expiry}
                          onChange={(e) =>
                            setEntries((v) =>
                              v.map((i) => (i.id === r.id ? { ...i, expiry: e.target.value } : i)),
                            )
                          }
                        />
                      ),
                    },
                    { label: 'รวม (กรัม)', render: (r) => n(r.quantity * r.weight) },
                    {
                      label: 'ลบ',
                      render: (r) => (
                        <button
                          aria-label={`ลบ ${r.product.name}`}
                          className="text-rose-600"
                          onClick={() => setEntries((v) => v.filter((i) => i.id !== r.id))}
                        >
                          ลบ
                        </button>
                      ),
                    },
                  ]}
                  empty="สแกนหรือค้นหาสินค้าเพื่อเริ่มบันทึก"
                />
              </div>
            </Panel>
          )}
        </div>
        <div className="space-y-5">
          <Panel title="สรุปการรับอาหาร">
            <p className="text-3xl font-semibold text-emerald-700">
              {n(noGoods ? 0 : pieces)} <span className="text-xs font-normal">ชิ้น</span>
            </p>
            <p className="text-sm mt-3">
              {n(noGoods ? 0 : grams / 1000, 3)} กก.{' '}
              <span className="text-slate-400 text-xs">({n(noGoods ? 0 : grams)} กรัม)</span>
            </p>
            <div className="mt-5 border-t pt-4">
              {!noGoods && (
                <PhotoUpload purpose="pickup" value={photo} onChange={setPhoto} onBusy={setUploading} />
              )}
              <label className="block text-xs mt-4">
                หมายเหตุ
                <textarea
                  className="console-input w-full mt-1"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <ActionButton
                isLoading={busy || uploading}
                loadingText={uploading ? 'กำลังอัปโหลดรูป…' : 'กำลังบันทึกรับเข้า…'}
                disabled={
                  busy || uploading || !branch || (!noGoods && (!photo || !entries.length || !checks[3]))
                }
                className="console-primary w-full mt-4"
                onClick={async () => {
                  setBusy(true);
                  requestKey.current ??= clientId();
                  const result = await app.submitWithQueue(
                    '/api/pickups',
                    {
                      branchId: branch,
                      declarationId: noGoods ? undefined : reviewedNotice ? reviewedNotice.id : ready?.id,
                      declarationRevision: noGoods
                        ? undefined
                        : reviewedNotice
                          ? reviewedNotice.revision
                          : ready?.revision,
                      noGoodsFlag: noGoods,
                      checkPackaging: checks[0],
                      checkExpiry: checks[1],
                      checkStorage: checks[2],
                      qualityAcknowledged: checks[3],
                      photoUrl: photo || undefined,
                      note,
                      idempotencyKey: requestKey.current,
                      items: noGoods
                        ? []
                        : entries.map((r) => ({
                            productId: r.product.id,
                            quantityPcs: r.quantity,
                            weightOverrideGrams: r.weight,
                            expiryDate: r.expiry || undefined,
                          })),
                    },
                    'รับอาหารแบบตาราง',
                  );
                  setBusy(false);
                  if (!result.ok) c.setNotice(result.error ?? 'บันทึกไม่สำเร็จ');
                  else {
                    c.setNotice(
                      result.queued ? 'เก็บลงคิวรอส่งแล้ว ยังไม่ยืนยันเข้าสต็อก' : 'บันทึกรายการรับอาหารแล้ว',
                    );
                    setReviewedNotice(undefined);
                    setEntries([]);
                    setPhoto('');
                    setChecks([false, false, false, false]);
                    requestKey.current = null;
                  }
                }}
              >
                {noGoods
                  ? 'บันทึกไม่มีสินค้า'
                  : checks.every(Boolean)
                    ? 'ยืนยันรับเข้าสต็อก'
                    : 'บันทึกไม่ผ่านเกณฑ์ / ส่งคืน'}
              </ActionButton>
            </div>
          </Panel>
          <p className="text-[11px] text-slate-500 px-1">
            อาหารที่ไม่ผ่าน Food Safety จะไม่ถูกเพิ่มเข้าคลังที่ส่งต่อได้
          </p>
        </div>
      </div>
      {newCode !== null && (
        <NewProductModal
          key={newCode}
          open
          initialBarcode={newCode}
          onClose={() => setNewCode(null)}
          onCreated={add}
        />
      )}
    </>
  );
}
export function StockOperations({ mode = 'stock' }: { mode?: 'stock' | 'transfer' | 'deliver' }) {
  const app = useApp();
  const c = useConsole();
  const stock = app.data?.myStock ?? [];
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [target, setTarget] = useState('');
  const [community, setCommunity] = useState('');
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState(1);
  const [homes, setHomes] = useState(1);
  const [photo, setPhoto] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestKey = useRef<string | null>(null);
  if (app.loading) return <ListSkeleton variant="table" />;
  const filtered = stock.filter((i) => i.productName.includes(search) || i.barcode.includes(search));
  const selectedItems = stock.filter((i) => (selected[i.id] ?? 0) > 0);
  const count = selectedItems.reduce((s, i) => s + selected[i.id], 0);
  const grams = selectedItems.reduce((s, i) => s + selected[i.id] * i.weightPerUnitGrams, 0);
  const canTransfer = ['RECEIVER', 'BOTH', 'DISTRICT_ADMIN', 'PROVINCE_ADMIN'].includes(c.user.role);
  const canDeliver = ['SENDER', 'BOTH', 'DISTRICT_ADMIN', 'PROVINCE_ADMIN'].includes(c.user.role);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Link href="/operations/stock" className={mode === 'stock' ? 'console-primary' : 'console-secondary'}>
          สต็อกของฉัน
        </Link>
        {canTransfer && (
          <Link
            href="/operations/transfer"
            className={mode === 'transfer' ? 'console-primary' : 'console-secondary'}
          >
            โอนให้ผู้ส่ง
          </Link>
        )}
        {canDeliver && (
          <Link
            href="/operations/deliver"
            className={mode === 'deliver' ? 'console-primary' : 'console-secondary'}
          >
            ส่งมอบ
          </Link>
        )}
      </div>
      <Panel
        title="คลังสินค้าในมือฉัน"
        subtitle={`${n(stock.reduce((s, i) => s + i.quantityPcs, 0))} ชิ้น · เลือกเฉพาะรายการและจำนวนที่จะทำงาน`}
        actions={
          <input
            className="console-input"
            placeholder="ค้นหาสินค้า / บาร์โค้ด"
            aria-label="ค้นหาสต็อก"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        }
      >
        <DataTable
          rows={filtered}
          columns={[
            {
              label: 'เลือก',
              render: (r) => (
                <input
                  aria-label={`เลือก ${r.productName}`}
                  type="checkbox"
                  checked={(selected[r.id] ?? 0) > 0}
                  onChange={(e) =>
                    setSelected((v) => ({ ...v, [r.id]: e.target.checked ? r.quantityPcs : 0 }))
                  }
                />
              ),
            },
            { label: 'รูปสินค้า', render: (r) => <ProductImage imageId={r.imageId} name={r.productName} /> },
            {
              label: 'สินค้า',
              render: (r) => (
                <>
                  <strong>{r.productName}</strong>
                  <p className="text-[10px] text-slate-400 mt-1">{r.barcode}</p>
                </>
              ),
            },
            { label: 'สาขาต้นทาง', key: 'branchName' },
            { label: 'คงเหลือ', render: (r) => `${n(r.quantityPcs)} ชิ้น` },
            { label: 'น้ำหนัก (กรัม)', render: (r) => n(r.totalWeightGrams) },
            {
              label: 'จำนวนที่เลือก',
              render: (r) => (
                <input
                  type="number"
                  min={0}
                  max={r.quantityPcs}
                  aria-label={`จำนวนที่เลือก ${r.productName}`}
                  className="console-input w-24"
                  value={selected[r.id] ?? 0}
                  onChange={(e) =>
                    setSelected((v) => ({
                      ...v,
                      [r.id]: Math.min(r.quantityPcs, Math.max(0, Number(e.target.value))),
                    }))
                  }
                />
              ),
            },
          ]}
          empty="ยังไม่มีสินค้าในคลังของบัญชีนี้"
        />
      </Panel>
      {mode !== 'stock' && (
        <Panel
          title={mode === 'transfer' ? 'โอนสินค้าให้ผู้ส่งในพื้นที่' : 'ข้อมูลการส่งมอบ'}
          subtitle={`เลือก ${n(count)} ชิ้น · ${n(grams / 1000, 3)} กก.`}
        >
          <div className="grid lg:grid-cols-2 gap-5">
            {mode === 'transfer' ? (
              <label className="text-xs">
                ผู้รับโอน
                <select
                  className="console-input block w-full mt-1"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="">เลือกผู้รับโอน</option>
                  {app.data?.users
                    .filter(
                      (u) => u.id !== c.user.id && ['SENDER', 'BOTH', 'DISTRICT_ADMIN'].includes(u.role),
                    )
                    .map((u) => (
                      <option value={u.id} key={u.id}>
                        {u.fullName} · {u.areaLabel}
                      </option>
                    ))}
                </select>
              </label>
            ) : (
              <>
                <label className="text-xs">
                  หมู่บ้าน / ชุมชน
                  <select
                    className="console-input block w-full mt-1"
                    value={community}
                    onChange={(e) => setCommunity(e.target.value)}
                  >
                    <option value="">เลือกพื้นที่ส่งมอบ</option>
                    {app.data?.communities.map((v) => (
                      <option value={v.id} key={v.id}>
                        {v.fullLabel}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex gap-4">
                  <label className="text-xs">
                    จำนวนคน
                    <input
                      className="console-input block mt-1 w-28"
                      type="number"
                      min={1}
                      value={people}
                      onChange={(e) => setPeople(Number(e.target.value))}
                    />
                  </label>
                  <label className="text-xs">
                    จำนวนครัวเรือน
                    <input
                      className="console-input block mt-1 w-28"
                      type="number"
                      min={1}
                      value={homes}
                      onChange={(e) => setHomes(Number(e.target.value))}
                    />
                  </label>
                </div>
                <PhotoUpload purpose="delivery" value={photo} onChange={setPhoto} onBusy={setUploading} />
              </>
            )}
          </div>
          <div className="mt-5 flex justify-end">
            <ActionButton
              isLoading={busy || uploading}
              loadingText={
                uploading ? 'กำลังอัปโหลดรูป…' : mode === 'transfer' ? 'กำลังโอนสต็อก…' : 'กำลังส่งมอบ…'
              }
              className="console-primary"
              disabled={
                busy ||
                uploading ||
                !count ||
                (mode === 'transfer'
                  ? !target || !canTransfer
                  : !community || !photo || people < 1 || homes < 1 || !canDeliver)
              }
              onClick={async () => {
                setBusy(true);
                requestKey.current ??= clientId();
                const result = await app.submitWithQueue(
                  mode === 'transfer' ? '/api/stock/transfer' : '/api/deliveries',
                  {
                    idempotencyKey: requestKey.current,
                    items: selectedItems.map((i) => ({ stockItemId: i.id, quantityPcs: selected[i.id] })),
                    ...(mode === 'transfer'
                      ? { toUserId: target }
                      : {
                          communityId: community,
                          communityName: app.data?.communities.find((v) => v.id === community)?.fullLabel,
                          vulnerablePeople: people,
                          households: homes,
                          photoUrl: photo,
                        }),
                  },
                  mode === 'transfer' ? 'โอนอาหาร' : 'ส่งมอบอาหาร',
                );
                setBusy(false);
                if (!result.ok) c.setNotice(result.error ?? 'บันทึกไม่สำเร็จ');
                else {
                  c.setNotice(
                    result.queued
                      ? 'บันทึกลงคิวรอส่งแล้ว ยังไม่ยืนยันตัดสต็อก'
                      : 'บันทึกสำเร็จและปรับยอดสต็อกแล้ว',
                  );
                  setSelected({});
                  setPhoto('');
                  requestKey.current = null;
                }
              }}
            >
              {mode === 'transfer' ? 'ยืนยันโอนสต็อก' : 'ยืนยันส่งมอบ'}
            </ActionButton>
          </div>
        </Panel>
      )}
    </>
  );
}
