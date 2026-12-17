'use client';
import { ActionButton, Spinner } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import { ProductImage } from '@/components/ProductImage';
import { useState } from 'react';
import { useApp } from '@/components/AppContext';
import { useConsole } from './ConsoleContext';
import { DataTable, EditForm, n, Panel, type Field } from './ConsoleUI';
import { CATEGORIES } from '@/lib/types';
import { branchMapUrl, hasCoordinates } from '@/lib/branch-location.mjs';
import {
  ROLE_LABELS,
  type ConsoleProduct,
  type ConsoleUser,
  type ConsoleLocation,
  type ConsoleCommunity,
} from '@/lib/console-types';
type Edit = { title: string; initial: Record<string, unknown>; fields: Field[] };
export function MasterData({ module }: { module: 'products' | 'users' | 'locations' }) {
  const [stores, setStores] = useState(false);
  const app = useApp();
  const c = useConsole();
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState(false);
  const [inactive, setInactive] = useState(false);
  const [tab, setTab] = useState<'branch' | 'subdistrict' | 'community'>('branch');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [importReason, setImportReason] = useState('');
  const [uploading, setUploading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const meta = c.meta;
  const writable = c.user.role === 'PROVINCE_ADMIN';
  if (!meta)
    return c.notice ? (
      <ActionButton action={c.refresh} loadingText="กำลังโหลด…" className="console-secondary">
        ลองโหลดใหม่
      </ActionButton>
    ) : (
      <ListSkeleton variant="table" rows={6} />
    );
  const activeBranches = meta.branches.filter(
    (b) => b.is_active && (!c.district || b.district_id === Number(c.district)),
  );
  const refreshAll = () => Promise.all([c.refresh(), app.refresh()]);
  const districtOptions = meta.districts.map((d) => ({ value: d.id, label: d.name_th }));
  const subs = meta.subdistricts.map((s) => ({
    value: s.id,
    label: `${s.name_th} (${meta.districts.find((d) => d.id === s.district_id)?.name_th ?? ''})`,
  }));
  function openProduct(p?: ConsoleProduct) {
    setEdit({
      title: p ? 'แก้ไข / อนุมัติสินค้า' : 'เพิ่มสินค้า',
      initial: {
        action: 'product',
        ...(p
          ? {
              id: p.id,
              imageId: p.image_id,
              barcode: p.barcode,
              name: p.product_name,
              categoryId: p.category_id,
              weight: p.default_weight_grams,
              verified: p.is_verified,
            }
          : { categoryId: 1, weight: 1, verified: false }),
      },
      fields: [
        { name: 'barcode', label: 'บาร์โค้ด', required: true },
        { name: 'name', label: 'ชื่อสินค้า', required: true },
        {
          name: 'categoryId',
          label: 'หมวดหมู่',
          type: 'select',
          options: CATEGORIES.map((c) => ({ value: c.id, label: c.name })),
        },
        {
          name: 'weight',
          label: 'น้ำหนักมาตรฐาน (กรัม)',
          type: 'number',
          required: true,
          min: 1,
          max: 50000,
        },
        { name: 'verified', label: 'ตรวจสอบและอนุมัติสินค้าแล้ว', type: 'checkbox' },
      ],
    });
  }
  function openUser(u?: ConsoleUser) {
    setEdit({
      title: u ? 'แก้ไขผู้ใช้และสิทธิ์' : 'สร้างบัญชีเจ้าหน้าที่',
      initial: {
        action: 'user',
        ...(u
          ? {
              id: u.id,
              code: u.code,
              username: u.username,
              branchId: u.branch_id,
              fullName: u.full_name,
              role: u.role,
              network: u.network_affiliation,
              districtId: u.district_id,
              subdistrictId: u.subdistrict_id,
              active: u.is_active,
            }
          : {
              role: stores ? 'STORE_STAFF' : 'BOTH',
              network: 'อื่นๆ',
              districtId: c.user.districtId ?? 1,
              subdistrictId: null,
              active: true,
            }),
      },
      fields: [
        { name: 'code', label: 'รหัสเจ้าหน้าที่ (ไม่ซ้ำ)', required: true },
        { name: 'username', label: 'ชื่อ Login (a-z, 0-9, . _ -)', required: true },
        { name: 'fullName', label: 'ชื่อและนามสกุล', required: true },
        ...(stores
          ? [
              {
                name: 'branchId',
                label: 'สาขา 7-Eleven',
                type: 'select' as const,
                required: true,
                options: [
                  { value: '', label: 'เลือกสาขา' },
                  ...meta!.branches
                    .filter((b) => b.is_active)
                    .map((b) => ({ value: b.id, label: b.branch_code + ' · ' + b.branch_name })),
                ],
              },
            ]
          : ([
              {
                name: 'role',
                label: 'บทบาท',
                type: 'select',
                options: Object.entries(ROLE_LABELS)
                  .filter(([key]) => key !== 'STORE_STAFF')
                  .map(([value, label]) => ({ value, label })),
              },
              {
                name: 'network',
                label: 'เครือข่าย',
                type: 'select',
                options: [
                  'พชอ.',
                  'พชต.',
                  'อพม.',
                  'กำนัน',
                  'ผญบ.',
                  'อสม.',
                  'รพ.สต.',
                  'อบต./เทศบาล',
                  'จังหวัด',
                  'อื่นๆ',
                ].map((v) => ({ value: v, label: v })),
              },
              {
                name: 'districtId',
                label: 'อำเภอรับผิดชอบ (เว้นได้เฉพาะผู้ดูแลจังหวัด)',
                type: 'select',
                nullable: true,
                options: districtOptions,
              },
              {
                name: 'subdistrictId',
                label: 'ตำบลรับผิดชอบ',
                type: 'select',
                nullable: true,
                options: subs,
              },
            ] as Field[])),
        {
          name: 'password',
          label: u?.username
            ? 'รหัสผ่านใหม่ (เว้นไว้หากไม่เปลี่ยน)'
            : 'รหัสผ่านเริ่มต้น อย่างน้อย 12 ตัวอักษร',
          type: 'password',
          required: !u?.username,
        },
        { name: 'active', label: 'เปิดสิทธิ์ใช้งาน', type: 'checkbox' },
      ],
    });
  }
  function openBranch(b?: ConsoleLocation) {
    setEdit({
      title: b ? 'แก้ไขสาขา' : 'เพิ่มสาขาที่เข้าร่วม',
      initial: {
        action: 'branch',
        ...(b
          ? {
              id: b.id,
              code: b.branch_code,
              name: b.branch_name,
              districtId: b.district_id,
              subdistrictId: b.subdistrict_id,
              active: b.is_active,
              latitude: b.latitude,
              longitude: b.longitude,
              googleMapsUrl: b.google_maps_url,
            }
          : { districtId: Number(c.district) || 1, subdistrictId: null, active: true }),
      },
      fields: [
        { name: 'code', label: 'รหัสสาขาจริง', required: true },
        { name: 'name', label: 'ชื่อสาขา', required: true },
        { name: 'districtId', label: 'อำเภอ', type: 'select', options: districtOptions },
        { name: 'subdistrictId', label: 'ตำบล', type: 'select', nullable: true, options: subs },
        {
          name: 'latitude',
          label: 'ละติจูดสาขาจริง',
          type: 'number',
          nullable: true,
          min: -90,
          max: 90,
          step: 'any',
        },
        {
          name: 'longitude',
          label: 'ลองจิจูดสาขาจริง',
          type: 'number',
          nullable: true,
          min: -180,
          max: 180,
          step: 'any',
        },
        { name: 'googleMapsUrl', label: 'ลิงก์ Google Maps (HTTPS)', nullable: true },
        { name: 'active', label: 'เปิดใช้งานในโครงการ', type: 'checkbox' },
      ],
    });
  }
  function openSub(s?: { id: number; district_id: number; name_th: string }) {
    setEdit({
      title: s ? 'แก้ไขชื่อตำบล' : 'เพิ่มตำบลมาตรฐาน',
      initial: {
        action: 'subdistrict',
        ...(s
          ? { id: s.id, districtId: s.district_id, name: s.name_th }
          : { districtId: Number(c.district) || 1 }),
      },
      fields: [
        { name: 'id', label: 'รหัสตำบล (ใช้รหัสที่หน่วยงานรับรอง)', type: 'number', required: true, min: 1 },
        { name: 'name', label: 'ชื่อตำบล รวมคำนำหน้า ต.', required: true },
        { name: 'districtId', label: 'อำเภอ', type: 'select', options: districtOptions },
      ],
    });
  }
  function openCommunity(v?: ConsoleCommunity) {
    setEdit({
      title: v ? 'แก้ไขหมู่บ้าน / ชุมชน' : 'เพิ่มหมู่บ้าน / ชุมชน',
      initial: {
        action: 'community',
        ...(v
          ? {
              id: v.id,
              subdistrictId: v.subdistrict_id,
              name: v.name_th,
              villageNo: v.village_no,
              latitude: v.latitude,
              longitude: v.longitude,
              active: v.is_active,
            }
          : {
              subdistrictId: meta?.subdistricts.find(
                (s) => !c.district || s.district_id === Number(c.district),
              )?.id,
              latitude: null,
              longitude: null,
              active: true,
            }),
      },
      fields: [
        { name: 'subdistrictId', label: 'ตำบล', type: 'select', options: subs, required: true },
        { name: 'name', label: 'ชื่อหมู่บ้าน / ชุมชน', required: true },
        { name: 'villageNo', label: 'หมู่ที่ (เว้นได้สำหรับชุมชน)', nullable: true },
        {
          name: 'latitude',
          label: 'ละติจูดจริง (ถ้ามี)',
          type: 'number',
          nullable: true,
          min: -90,
          max: 90,
          step: 'any',
        },
        {
          name: 'longitude',
          label: 'ลองจิจูดจริง (ถ้ามี)',
          type: 'number',
          nullable: true,
          min: -180,
          max: 180,
          step: 'any',
        },
        { name: 'active', label: 'เปิดใช้งาน', type: 'checkbox' },
      ],
    });
  }
  const title =
    module === 'products'
      ? 'ทะเบียนสินค้าและการอนุมัติ'
      : module === 'users'
        ? 'ผู้ใช้งานและขอบเขตข้อมูล'
        : 'สาขา 7-Eleven และพื้นที่เป้าหมาย';
  return (
    <>
      <Panel
        title={title}
        subtitle={
          module === 'locations'
            ? 'ทะเบียนสาขาจริงตามพื้นที่ · ค้นหาชื่อ รหัสสาขา หรือเลือกอำเภอด้านบน'
            : 'ระบบบันทึกผู้แก้ไขและข้อมูลก่อน–หลัง การเปลี่ยนแปลงสำคัญต้องระบุเหตุผล'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <ActionButton
              isLoading={refreshing}
              loadingText="กำลังโหลด…"
              className="console-secondary"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await refreshAll();
                } finally {
                  setRefreshing(false);
                }
              }}
            >
              รีเฟรชข้อมูล
            </ActionButton>
            {writable && (
              <button
                className="console-primary"
                onClick={() => {
                  if (module === 'products') openProduct();
                  else if (module === 'users') openUser();
                  else if (tab === 'branch') openBranch();
                  else if (tab === 'subdistrict') openSub();
                  else openCommunity();
                }}
              >
                + เพิ่ม{module === 'products' ? 'สินค้า' : module === 'users' ? 'ผู้ใช้' : 'ข้อมูล'}
              </button>
            )}
          </div>
        }
      >
        {module === 'locations' && (
          <div className="flex flex-wrap gap-x-6 gap-y-2 mb-5 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 text-xs text-emerald-800">
            <span>
              <strong>{n(activeBranches.length)}</strong> สาขาเปิดใช้งาน
            </span>
            <span>
              <strong>{new Set(activeBranches.map((b) => b.district_id)).size}</strong> อำเภอตามพื้นที่เลือก
            </span>
            <span className="text-emerald-700/70">ข้อมูลอัปเดตจากทะเบียนกลาง</span>
          </div>
        )}
        <div className="flex flex-wrap gap-3 mb-5">
          <input
            className="console-input min-w-60"
            aria-label="ค้นหาทะเบียน"
            placeholder="ค้นหาชื่อ / รหัส / บาร์โค้ด"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {module === 'products' && (
            <label className="text-xs flex items-center gap-2">
              <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} />
              เฉพาะสินค้ารอตรวจสอบ
            </label>
          )}
          {module === 'locations' && (
            <>
              <select
                className="console-input"
                aria-label="ประเภททะเบียนพื้นที่"
                value={tab}
                onChange={(e) => setTab(e.target.value as typeof tab)}
              >
                <option value="branch">สาขา 7-Eleven</option>
                <option value="subdistrict">ตำบล</option>
                <option value="community">หมู่บ้าน / ชุมชน</option>
              </select>
              <label className="text-xs flex items-center gap-2">
                <input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} />
                แสดงรายการปิดใช้งานด้วย
              </label>
            </>
          )}
        </div>
        {module === 'products' && (
          <DataTable
            rows={meta.products.filter(
              (p) =>
                (!pending || !p.is_verified) &&
                (p.product_name.includes(search) || p.barcode.includes(search)),
            )}
            onRow={writable ? openProduct : undefined}
            columns={[
              {
                label: 'รูปสินค้า',
                render: (p) => <ProductImage imageId={p.image_id} name={p.product_name} />,
              },
              { label: 'บาร์โค้ด', key: 'barcode' },
              { label: 'สินค้า', key: 'product_name' },
              { label: 'หมวดหมู่', render: (p) => CATEGORIES.find((c) => c.id === p.category_id)?.name },
              { label: 'กรัม/ชิ้น', render: (p) => n(p.default_weight_grams) },
              {
                label: 'ตรวจสอบ',
                render: (p) => (
                  <span className={p.is_verified ? 'text-emerald-700' : 'text-amber-700'}>
                    {p.is_verified ? 'อนุมัติแล้ว' : 'รอตรวจสอบ'}
                  </span>
                ),
              },
              { label: 'บาร์โค้ดทางเลือก', render: (p) => p.aliases.join(', ') || '—' },
              {
                label: 'รวมรายการ',
                render: (p) =>
                  writable ? (
                    <button
                      className="text-emerald-700 underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEdit({
                          title: `รวม ${p.product_name} เข้าสินค้าอื่น`,
                          initial: {
                            action: 'merge',
                            sourceId: p.id,
                            targetId: meta.products.find((x) => x.id !== p.id)?.id,
                          },
                          fields: [
                            {
                              name: 'targetId',
                              label: 'สินค้าหลักที่ต้องการเก็บ',
                              type: 'select',
                              required: true,
                              options: meta.products
                                .filter((x) => x.id !== p.id)
                                .map((x) => ({ value: x.id, label: `${x.product_name} (${x.barcode})` })),
                            },
                          ],
                        });
                      }}
                    >
                      รวมบาร์โค้ด
                    </button>
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
        )}
        {module === 'users' && (
          <div className="flex flex-wrap gap-2 mb-4">
            {['เจ้าหน้าที่ภาครัฐ / เครือข่ายพื้นที่', 'เจ้าหน้าที่สถานประกอบการ (7-Eleven)'].map(
              (label, i) => (
                <button
                  key={label}
                  aria-pressed={stores === Boolean(i)}
                  className={stores === Boolean(i) ? 'console-primary' : 'console-secondary'}
                  onClick={() => {
                    setStores(Boolean(i));
                    setSearch('');
                  }}
                >
                  {label}
                </button>
              ),
            )}
          </div>
        )}
        {module === 'users' && (
          <DataTable
            key={String(stores)}
            rows={meta.users.filter(
              (u) =>
                (u.role === 'STORE_STAFF') === stores &&
                (!c.district || u.district_id === Number(c.district) || u.role === 'PROVINCE_ADMIN') &&
                (u.full_name.includes(search) || u.code.includes(search) || u.username?.includes(search)),
            )}
            onRow={writable ? openUser : undefined}
            columns={[
              { label: 'ชื่อ', key: 'full_name' },
              { label: 'รหัส', key: 'code' },
              { label: 'Login', render: (u) => u.username ?? 'ยังไม่มีบัญชี Login' },
              { label: 'บทบาท', render: (u) => ROLE_LABELS[u.role] },
              {
                label: stores ? 'สาขา' : 'เครือข่าย',
                render: (u) =>
                  stores
                    ? meta.branches.find((b) => b.id === u.branch_id)?.branch_name
                    : u.network_affiliation,
              },
              {
                label: 'พื้นที่',
                render: (u) => meta.districts.find((d) => d.id === u.district_id)?.name_th ?? 'ทั้งจังหวัด',
              },
              { label: 'สถานะ', render: (u) => (u.is_active ? 'เปิดใช้งาน' : 'ปิดใช้งาน') },
            ]}
          />
        )}
        {module === 'locations' && tab === 'branch' && (
          <DataTable
            rows={meta.branches.filter(
              (b) =>
                (inactive || b.is_active) &&
                (!c.district || b.district_id === Number(c.district)) &&
                (b.branch_name.toLocaleLowerCase().includes(search.toLocaleLowerCase()) ||
                  b.branch_code.includes(search)),
            )}
            onRow={writable ? openBranch : undefined}
            columns={[
              { label: 'รหัสสาขา', key: 'branch_code' },
              { label: 'สาขา', key: 'branch_name' },
              { label: 'อำเภอ', render: (b) => meta.districts.find((d) => d.id === b.district_id)?.name_th },
              {
                label: 'ตำบล',
                render: (b) => meta.subdistricts.find((s) => s.id === b.subdistrict_id)?.name_th ?? '—',
              },
              {
                label: 'พิกัดสาขา',
                render: (b) =>
                  hasCoordinates(b.latitude, b.longitude) ? `${b.latitude}, ${b.longitude}` : 'ยังไม่มีพิกัด',
              },
              {
                label: 'แผนที่',
                render: (b) => {
                  const url = branchMapUrl({
                    latitude: b.latitude,
                    longitude: b.longitude,
                    googleMapsUrl: b.google_maps_url,
                  });
                  return url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Google Maps
                    </a>
                  ) : (
                    '—'
                  );
                },
              },
              { label: 'เปิดใช้งาน', render: (b) => (b.is_active ? 'ใช่' : 'ไม่') },
            ]}
            empty="ยังไม่มีสาขาที่เปิดใช้งาน กรุณายืนยันรายชื่อผู้เข้าร่วมโครงการ"
          />
        )}
        {module === 'locations' && tab === 'subdistrict' && (
          <DataTable
            rows={meta.subdistricts.filter(
              (s) => (!c.district || s.district_id === Number(c.district)) && s.name_th.includes(search),
            )}
            onRow={writable ? openSub : undefined}
            columns={[
              { label: 'รหัสตำบล', key: 'id' },
              { label: 'ตำบล', key: 'name_th' },
              { label: 'อำเภอ', render: (s) => meta.districts.find((d) => d.id === s.district_id)?.name_th },
            ]}
          />
        )}
        {module === 'locations' && tab === 'community' && (
          <DataTable
            rows={meta.communities.filter(
              (v) =>
                (inactive || v.is_active) &&
                (!c.district || v.district_id === Number(c.district)) &&
                v.full_label.includes(search),
            )}
            onRow={writable ? openCommunity : undefined}
            columns={[
              { label: 'หมู่บ้าน / ชุมชน', key: 'full_label' },
              { label: 'หมู่ที่', render: (v) => v.village_no ?? '—' },
              {
                label: 'พิกัด',
                render: (v) =>
                  v.latitude && v.longitude ? `${v.latitude}, ${v.longitude}` : 'ยังไม่มีพิกัด',
              },
              { label: 'เปิดใช้งาน', render: (v) => (v.is_active ? 'ใช่' : 'ไม่') },
            ]}
          />
        )}
      </Panel>
      {module === 'products' && writable && (
        <Panel
          title="Import / Export สินค้า"
          subtitle="ใช้ไฟล์ Export เป็นแม่แบบ · บาร์โค้ดต้องเป็นข้อความ · รองรับ CSV / XLSX ไม่เกิน 2 MB และ 5,000 รายการ"
        >
          <div className="flex flex-wrap gap-3">
            <a className="console-secondary" href="/api/admin/products/file?format=xlsx">
              Export Excel / แม่แบบ
            </a>
            <a className="console-secondary" href="/api/admin/products/file?format=csv">
              Export CSV
            </a>
            <input
              className="console-input flex-1"
              aria-label="เหตุผลนำเข้าสินค้า"
              placeholder="เหตุผลการนำเข้าอย่างน้อย 8 ตัวอักษร"
              value={importReason}
              onChange={(e) => setImportReason(e.target.value)}
            />
            <label className={`console-primary ${uploading ? 'opacity-50' : ''}`}>
              {uploading ? (
                <span role="status">
                  <Spinner /> กำลังนำเข้า…
                </span>
              ) : (
                'เลือกไฟล์และนำเข้า'
              )}
              <input
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  if (importReason.trim().length < 8) {
                    c.setNotice('กรุณาระบุเหตุผลอย่างน้อย 8 ตัวอักษรก่อนเลือกไฟล์');
                    return;
                  }
                  setUploading(true);
                  try {
                    const f = new FormData();
                    f.set('file', file);
                    f.set('reason', importReason);
                    const r = await fetch('/api/admin/products/file', {
                      method: 'POST',
                      headers: { 'x-sfs-actor-id': c.user.id },
                      body: f,
                    });
                    const json = await r.json();
                    if (!r.ok) throw new Error(json.error);
                    c.setNotice(`นำเข้าสินค้า ${json.count} รายการแล้ว`);
                    await refreshAll();
                  } catch (e) {
                    c.setNotice(e instanceof Error ? e.message : 'นำเข้าไม่สำเร็จ');
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
          </div>
        </Panel>
      )}
      {edit && (
        <EditForm
          title={edit.title}
          initial={edit.initial}
          fields={edit.fields}
          auditReasonFor={
            edit.initial.action === 'merge'
              ? 'merge'
              : edit.initial.action === 'product'
                ? 'verified'
                : edit.initial.action === 'branch' && edit.initial.id
                  ? 'active'
                  : undefined
          }
          onClose={() => setEdit(null)}
          onSave={async (v) => {
            const payload = { ...v };
            if (payload.googleMapsUrl === '') payload.googleMapsUrl = null;
            for (const key of [
              'categoryId',
              'weight',
              'districtId',
              'subdistrictId',
              'latitude',
              'longitude',
            ])
              if (key in payload)
                payload[key] = payload[key] === null || payload[key] === '' ? null : Number(payload[key]);
            if (payload.action === 'subdistrict') payload.id = Number(payload.id);
            const r = await fetch('/api/console/master', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-sfs-actor-id': c.user.id },
              body: JSON.stringify(payload),
            });
            const body = await r.json();
            if (!r.ok) throw new Error(body.error);
            c.setNotice('บันทึกข้อมูลและ Audit Log แล้ว');
            await refreshAll();
          }}
        />
      )}
    </>
  );
}
