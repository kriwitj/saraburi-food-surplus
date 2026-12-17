'use client';
import { ListSkeleton } from '@/components/ListSkeleton';
import { useConsole, useConsoleQuery } from './ConsoleContext';
import { DataTable, n, Panel, Status } from './ConsoleUI';
import { CATEGORIES } from '@/lib/types';
interface DashboardData {
  totals: {
    grams: number;
    pieces: number;
    people: number;
    households: number;
    co2: number;
    completion: number | null;
  };
  categories: Record<string, string>;
  districts: { id: number; name_th: string; grams: string; pieces: string }[];
  branches: { id: string; name_th: string; grams: string; pieces: string }[];
  aging: {
    id: string;
    product_name: string;
    holder: string;
    branch_name: string;
    quantity_pcs: number;
    age_hours: number;
    expiry_date: string | null;
    alert: string;
  }[];
  counts: { branches: string; unverified: string };
}
export function Dashboard() {
  const c = useConsole();
  const q = useConsoleQuery<DashboardData>(`/api/console/dashboard?${c.params}`);
  if (q.error)
    return (
      <p role="alert" className="text-rose-700">
        {q.error}
      </p>
    );
  if (q.loading || !q.data) return <ListSkeleton variant="dashboard" rows={5} />;
  const d = q.data;
  const t = d.totals;
  const max = Math.max(1, ...Object.values(d.categories).map(Number));
  const cards = [
    ['น้ำหนักส่งมอบ', n(t.grams / 1000, 3), 'กิโลกรัม · ' + n(t.grams) + ' กรัม'],
    ['อาหารถึงมือผู้รับ', n(t.pieces), 'ชิ้น'],
    ['กลุ่มเปราะบาง', n(t.people), 'คน-ครั้ง'],
    ['ครัวเรือนที่ได้รับ', n(t.households), 'ครัวเรือน-ครั้ง'],
    ['ลดก๊าซเรือนกระจก', n(t.co2, 2), 'kgCO₂e · ค่าประมาณ'],
    [
      'อัตราส่งมอบสำเร็จ',
      t.completion === null ? '—' : n(t.completion, 1) + '%',
      'ติดตามล็อตรับเข้าในช่วงที่เลือก',
    ],
  ];
  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-emerald-700 font-medium">ภาพรวมจังหวัดสระบุรี</p>
          <p className="mt-1 text-xs text-slate-500">ติดตามอาหารจากสาขา สู่มือผู้รับอย่างปลอดภัย</p>
        </div>
        <span className="text-[11px] bg-white border rounded-full px-4 py-2">
          {n(d.counts.branches)} สาขาเปิดใช้งาน · {n(d.counts.unverified)} สินค้ารอตรวจสอบ
        </span>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
        {cards.map(([label, value, unit], i) => (
          <article
            key={label}
            className={`rounded-2xl border p-5 ${i === 0 ? 'bg-[#086b50] text-white border-emerald-800' : 'bg-white border-slate-200'}`}
          >
            <p className={`text-[11px] ${i === 0 ? 'text-emerald-100' : 'text-slate-500'}`}>{label}</p>
            <p className="text-3xl font-semibold tracking-tight mt-4 mb-2">{value}</p>
            <p className={`text-[10px] ${i === 0 ? 'text-emerald-100/70' : 'text-slate-400'}`}>{unit}</p>
          </article>
        ))}
      </div>
      <div className="grid xl:grid-cols-[1.1fr_1fr] gap-6">
        <Panel title="อาหารที่ส่งมอบ แยก 7 หมวดหมู่" subtitle="หน่วยกิโลกรัม · คำนวณจากน้ำหนักรายการส่งมอบ">
          <div className="space-y-5 py-2">
            {CATEGORIES.map((cat) => (
              <div key={cat.code}>
                <div className="flex justify-between text-xs mb-2">
                  <span>{cat.name}</span>
                  <strong>{n(Number(d.categories[cat.code]) / 1000, 3)} กก.</strong>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${(Number(d.categories[cat.code]) / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="อันดับผลงานรายอำเภอ" subtitle="น้ำหนักที่ส่งมอบถึงกลุ่มเปราะบาง">
          <DataTable
            rows={d.districts}
            columns={[
              { label: 'อำเภอ', key: 'name_th' },
              {
                label: 'น้ำหนัก (กก.)',
                render: (r) => <strong className="text-emerald-700">{n(Number(r.grams) / 1000, 3)}</strong>,
              },
              { label: 'จำนวน (ชิ้น)', render: (r) => n(r.pieces) },
            ]}
          />
        </Panel>
      </div>
      <Panel title="สาขาที่ส่งต่ออาหาร" subtitle="จัดอันดับจากน้ำหนักส่งมอบในช่วงที่เลือก">
        <DataTable
          rows={d.branches}
          columns={[
            { label: 'สาขา 7-Eleven', key: 'name_th' },
            { label: 'น้ำหนัก (กก.)', render: (r) => n(Number(r.grams) / 1000, 3) },
            { label: 'จำนวน (ชิ้น)', render: (r) => n(r.pieces) },
          ]}
        />
      </Panel>
      <Panel
        title="Stock Aging & Food Safety"
        subtitle="สต็อกปัจจุบันทุกวันที่รับเข้า · ค้างเกิน 24 ชั่วโมง / ใกล้หมดอายุภายใน 1 วัน / ยังไม่ระบุวันหมดอายุ"
      >
        <DataTable
          rows={d.aging}
          columns={[
            { label: 'สินค้า', key: 'product_name' },
            { label: 'ผู้ถือครอง', key: 'holder' },
            { label: 'สาขา', key: 'branch_name' },
            { label: 'จำนวน', render: (r) => n(r.quantity_pcs) },
            { label: 'ค้าง (ชม.)', render: (r) => n(r.age_hours) },
            { label: 'หมดอายุ', render: (r) => r.expiry_date ?? 'ยังไม่ระบุ' },
            { label: 'สถานะ', render: (r) => <Status value={r.alert} /> },
          ]}
          empty="ไม่มีรายการที่ต้องติดตาม"
        />
      </Panel>
      <p className="text-[10px] text-slate-400">
        จำนวนคน/ครัวเรือนเป็นยอดครั้งที่ได้รับบริการ ไม่ใช่บุคคลไม่ซ้ำ · CO₂ ใช้ตัวคูณสมมติ 1.9 kgCO₂e/กก.
        ต้องยืนยันก่อนรายงานทางการ · อัตราสำเร็จ = ชิ้นที่ส่งมอบจากล็อตรับเข้าในช่วงที่เลือกภายในวันสิ้นสุด ÷
        ชิ้นรับเข้าที่ผ่านเกณฑ์
      </p>
    </>
  );
}
