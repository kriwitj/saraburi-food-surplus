'use client';

import { ActionButton } from '@/components/ActionButton';
import { ListSkeleton } from '@/components/ListSkeleton';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, LocateFixed, MapPin, Store } from 'lucide-react';
import type { BranchItem } from '@/lib/types';
import { branchMapUrl, distanceKm, hasCoordinates } from '@/lib/branch-location.mjs';

const pageSize = 6;
const quickFilters = [
  ['all', 'ทั้งหมด'],
  ['reported', 'แจ้งสินค้าแล้ว'],
  ['unreported', 'ยังไม่แจ้งสินค้า'],
] as const;
type QuickFilter = (typeof quickFilters)[number][0];
type Position = { latitude: number; longitude: number; accuracy: number };

function reportsFor(branch: BranchItem) {
  return branch.pending?.length ? branch.pending : branch.ready ? [branch.ready] : [];
}

function branchDistance(branch: BranchItem, position: Position | null) {
  return position && hasCoordinates(branch.latitude, branch.longitude)
    ? distanceKm(position.latitude, position.longitude, branch.latitude!, branch.longitude!)
    : null;
}

function distanceLabel(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} ม.` : `${km.toFixed(1)} กม.`;
}

function formatCode(code: string) {
  return /^\d+$/.test(code) ? code.padStart(5, '0') : code;
}

export function BranchSelector({
  branches,
  value,
  onChange,
}: {
  branches: BranchItem[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('');
  const [filter, setFilter] = useState<QuickFilter>('reported');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef({ sequence: 0 });
  const districts = [...new Map(branches.map((b) => [b.districtId, b.districtName])).entries()];
  const query = search.trim().toLocaleLowerCase('th');
  const matches = branches
    .filter(
      (branch) =>
        (!district || branch.districtId === Number(district)) &&
        `${branch.branchName} ${branch.branchCode} ${formatCode(branch.branchCode)}`
          .toLocaleLowerCase('th')
          .includes(query),
    )
    .map((branch) => ({ branch, reported: reportsFor(branch).length > 0 }));
  const reportedCount = matches.filter(({ reported }) => reported).length;
  const counts: Record<QuickFilter, number> = {
    all: matches.length,
    reported: reportedCount,
    unreported: matches.length - reportedCount,
  };
  const ranked = matches
    .filter(({ reported }) => filter === 'all' || reported === (filter === 'reported'))
    .map(({ branch }) => ({
      branch,
      distance: branchDistance(branch, position),
    }))
    .sort((a, b) => {
      if (a.distance === b.distance) return 0;
      return (a.distance ?? Infinity) - (b.distance ?? Infinity);
    });
  const visible = ranked.slice(0, visibleCount);
  const remaining = ranked.length - visible.length;
  const selected = branches.find((b) => b.id === value);
  const mapUrl = selected ? branchMapUrl(selected) : null;

  const locate = useCallback(() => {
    setMessage('');
    if (!window.isSecureContext) {
      setMessage('ตำแหน่งต้องใช้ HTTPS หรือ localhost กรุณาค้นหาสาขาด้านล่างแทน');
      return;
    }
    if (!navigator.geolocation) {
      setMessage('อุปกรณ์ไม่รองรับตำแหน่ง กรุณาค้นหาสาขาด้านล่าง');
      return;
    }
    setLocating(true);
    const current = ++request.current.sequence;
    navigator.geolocation.getCurrentPosition(
      (result) => {
        if (current !== request.current.sequence) return;
        setPosition({
          latitude: result.coords.latitude,
          longitude: result.coords.longitude,
          accuracy: result.coords.accuracy,
        });
        setVisibleCount(pageSize);
        setLocating(false);
        setMessage('เรียงสาขาที่มีพิกัดจากใกล้ไปไกลแล้ว กรุณาเลือกสาขาที่เข้ารับอาหาร');
      },
      (error) => {
        if (current !== request.current.sequence) return;
        setPosition(null);
        setLocating(false);
        setMessage(
          error.code === 1
            ? 'ไม่ได้รับอนุญาตตำแหน่ง ค้นหาหรือเลือกอำเภอได้ตามปกติ'
            : error.code === 3
              ? 'ค้นหาตำแหน่งนานเกินไป ลองใหม่หรือค้นหาสาขาเองได้'
              : 'ไม่พบตำแหน่งปัจจุบัน กรุณาเปิด GPS หรือตัวเลือกตำแหน่ง แล้วลองใหม่ หรือค้นหาสาขาเอง',
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    const requestState = request.current;
    const current = requestState.sequence;
    // Reuse an existing grant. The first prompt is triggered by the user's tap.
    if (window.isSecureContext && navigator.permissions) {
      void navigator.permissions
        .query({ name: 'geolocation' })
        .then((permission) => {
          if (permission.state === 'granted' && current === requestState.sequence) locate();
        })
        .catch(() => {});
    }
    return () => {
      requestState.sequence++;
    };
  }, [locate]);

  return (
    <section aria-label="สาขา 7-Eleven ที่เข้ารับอาหาร" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold text-slate-700">
          <Store className="mr-1 inline h-4 w-4 text-emerald-700" />
          สาขา 7-Eleven ที่เข้ารับอาหาร
        </h2>
        <ActionButton
          isLoading={locating}
          loadingText="กำลังหาตำแหน่ง…"
          type="button"
          onClick={locate}
          disabled={locating}
          className="flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-xs font-medium text-emerald-800 disabled:opacity-50"
        >
          <LocateFixed size={15} />
          {position ? 'อัปเดตตำแหน่ง' : 'สาขาใกล้ฉัน'}
        </ActionButton>
      </div>
      <div className="grid grid-cols-[1fr_1fr] gap-2">
        <input
          aria-label="ค้นหาสาขา"
          type="search"
          placeholder="ชื่อ / รหัสสาขา"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setVisibleCount(pageSize);
          }}
          className="min-w-0 rounded-lg border border-slate-300 p-2 text-xs"
        />
        <select
          aria-label="กรองสาขาตามอำเภอ"
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setVisibleCount(pageSize);
          }}
          className="min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-xs"
        >
          <option value="">ทุกอำเภอในสิทธิ์</option>
          {districts.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div role="group" aria-label="กรองสถานะการแจ้งสินค้า" className="flex flex-wrap gap-1.5">
        {quickFilters.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-label={`${label} ${counts[key].toLocaleString('th-TH')} สาขา`}
            aria-pressed={filter === key}
            className="group inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-700 aria-pressed:text-white"
            onClick={() => {
              setFilter(key);
              setVisibleCount(pageSize);
            }}
          >
            {label}
            <span
              aria-hidden
              className="min-w-5 rounded-full bg-slate-100 px-1.5 py-0.5 text-center text-xs font-bold text-slate-800 tabular-nums group-aria-pressed:bg-white group-aria-pressed:text-emerald-900"
            >
              {counts[key].toLocaleString('th-TH')}
            </span>
          </button>
        ))}
      </div>
      {locating && <ListSkeleton variant="branch" rows={1} label="กำลังค้นหาสาขาใกล้ฉัน…" />}
      {message && (
        <p role="status" className="text-xs leading-5 text-slate-600">
          {message}
        </p>
      )}
      {position && (
        <p className="text-[10px] leading-5 text-slate-500">
          ระยะเส้นตรงโดยประมาณ · ค่าความคลาดเคลื่อนตำแหน่ง ±{Math.round(position.accuracy)} ม. ·
          สาขาไม่มีพิกัดอยู่ท้ายรายการ
        </p>
      )}
      <ul id="receive-branches" aria-label="รายการสาขา" className="space-y-2">
        {visible.map(({ branch, distance }) => (
          <li key={branch.id}>
            <BranchRow
              branch={branch}
              distance={distance}
              selected={branch.id === value}
              onSelect={() => onChange(branch.id === value ? '' : branch.id)}
            />
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-600" aria-live="polite">
        แสดง {visible.length} จาก {ranked.length} สาขา
      </p>
      {remaining > 0 && (
        <button
          type="button"
          className="min-h-11 w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900"
          onClick={() => setVisibleCount((count) => count + 10)}
        >
          แสดงสาขาถัดไป (+{Math.min(remaining, 10)} สาขา)
        </button>
      )}
      {!ranked.length && (
        <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-950">
          <p>
            {matches.length
              ? 'ไม่มีสาขาในสถานะที่เลือก ลองดูทุกสถานะ'
              : 'ไม่พบสาขาตามตัวกรอง ลองล้างคำค้นหรือเปลี่ยนอำเภอ'}
          </p>
          <button
            type="button"
            className="min-h-10 font-semibold underline"
            onClick={() => {
              if (!matches.length) {
                setSearch('');
                setDistrict('');
              }
              setFilter('all');
              setVisibleCount(pageSize);
            }}
          >
            {matches.length ? 'ดูทุกสถานะ' : 'ล้างตัวกรอง'}
          </button>
        </div>
      )}
      {selected && (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-xs">
          <p className="font-medium text-emerald-950">
            เลือกแล้ว · {formatCode(selected.branchCode)} {selected.branchName}
          </p>
          {!visible.some(({ branch }) => branch.id === selected.id) && (
            <button type="button" className="mt-2 text-emerald-800 underline" onClick={() => onChange('')}>
              ยกเลิกการเลือก
            </button>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {selected.branchPhone && (
              <a className="rounded-lg p-2.5 bg-emerald-700 text-white" href={'tel:' + selected.branchPhone}>
                โทรสาขา {selected.branchPhone}
              </a>
            )}
            {selected.ready?.phone && (
              <a className="rounded-lg p-2.5 border border-emerald-300" href={'tel:' + selected.ready.phone}>
                โทร {selected.ready.contact} · {selected.ready.phone}
              </a>
            )}
          </div>
          {mapUrl && (
            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-9 items-center gap-1 text-emerald-800 underline"
            >
              <MapPin size={14} />
              เปิด Google Maps
            </a>
          )}
        </div>
      )}
    </section>
  );
}

function BranchRow({
  branch,
  distance,
  selected,
  onSelect,
}: {
  branch: BranchItem;
  distance: number | null;
  selected: boolean;
  onSelect: () => void;
}) {
  const reports = reportsFor(branch);
  return (
    <button
      type="button"
      value={branch.id}
      aria-pressed={selected}
      onClick={onSelect}
      className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-emerald-700 aria-pressed:border-emerald-600 aria-pressed:bg-emerald-50"
    >
      <span className="min-w-0 text-sm font-semibold break-words text-slate-900">
        <span className="mr-1.5 text-xs font-semibold text-emerald-800 tabular-nums">
          {formatCode(branch.branchCode)}
        </span>
        {branch.branchName}
      </span>
      <span className="flex items-center justify-end gap-1.5 text-xs font-semibold text-slate-700">
        {distance !== null
          ? `≈ ${distanceLabel(distance)}`
          : !hasCoordinates(branch.latitude, branch.longitude)
            ? 'ไม่มีพิกัด'
            : null}
        {selected && <Check size={16} className="shrink-0 text-emerald-700" aria-hidden />}
      </span>
      <span className="col-span-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
        <span>{branch.districtName}</span>
        <span
          className={`rounded-full px-2 py-1 font-semibold ${reports.length ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-950'}`}
        >
          {reports.length ? 'แจ้งสินค้าแล้ว' : 'ยังไม่แจ้งสินค้า'}
        </span>
        {reports.length > 0 && (
          <span>
            {reports.length} รอบ ·{' '}
            {reports.reduce((sum, entry) => sum + entry.total, 0).toLocaleString('th-TH')} ชิ้น
          </span>
        )}
      </span>
    </button>
  );
}
