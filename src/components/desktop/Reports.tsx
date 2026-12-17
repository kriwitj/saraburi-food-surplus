'use client';
import { useState } from 'react';
import { useConsole, useConsoleQuery } from './ConsoleContext';
import { DataTable, n, Panel } from './ConsoleUI';
import type { ReportRow } from '@/lib/console-types';
export function Reports() {
  const c = useConsole();
  const [group, setGroup] = useState('month');
  const q = useConsoleQuery<{ rows: ReportRow[] }>(`/api/console/reports?${c.params}`);
  const rows = q.data?.rows ?? [];
  const total = rows.reduce(
    (s, r) => ({
      grams: s.grams + Number(r.total_weight_grams),
      pieces: s.pieces + r.total_pieces,
      people: s.people + r.vulnerable_people_count,
      homes: s.homes + r.households_count,
    }),
    { grams: 0, pieces: 0, people: 0, homes: 0 },
  );
  return (
    <>
      <div className="grid md:grid-cols-4 gap-4">
        {[
          ['น้ำหนักรวม', `${n(total.grams / 1000, 3)} กก.`],
          ['จำนวนอาหาร', `${n(total.pieces)} ชิ้น`],
          ['กลุ่มเปราะบาง', `${n(total.people)} คน-ครั้ง`],
          ['ครัวเรือน', `${n(total.homes)} ครัวเรือน-ครั้ง`],
        ].map(([label, value]) => (
          <div className="rounded-xl border bg-white p-5" key={label}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-xl font-semibold mt-3 text-emerald-800">{value}</p>
          </div>
        ))}
      </div>
      <Panel
        title="แบบบันทึกอาหารส่วนเกิน จังหวัดสระบุรี"
        subtitle="คอลัมน์อ้างอิงแบบฟอร์มดอนพุด/หนองแซง · น้ำหนัก 7 หมวดหมู่เป็นกรัม"
        actions={
          <div className="flex gap-2">
            <select
              aria-label="แยกชีต Excel"
              className="console-input"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              <option value="month">แยกชีตตามเดือน</option>
              <option value="district">แยกชีตตามอำเภอ</option>
            </select>
            <a href={`/api/admin/reports/export?${c.params}&group=${group}`} className="console-primary">
              Export Excel (.xlsx)
            </a>
          </div>
        }
      >
        {q.error && (
          <p role="alert" className="text-rose-700 text-xs">
            {q.error}
          </p>
        )}
        <DataTable
          rows={rows.slice(0, 200)}
          columns={[
            { label: 'วันที่', key: 'delivery_date' },
            { label: 'สาขาที่เข้ารับ', key: 'branch_name' },
            ...(['dairy', 'bakery', 'beverage', 'meat', 'produce', 'other', 'coffee'] as const).map(
              (key, i) => ({
                label: [
                  'นม (กรัม)',
                  'เบเกอรี่ (กรัม)',
                  'เครื่องดื่ม (กรัม)',
                  'จากสัตว์ (กรัม)',
                  'ผัก/ผลไม้ (กรัม)',
                  'อื่นๆ (กรัม)',
                  'กากกาแฟ (กรัม)',
                ][i],
                render: (r: ReportRow) => n(r[`${key}_grams`]),
              }),
            ),
            { label: 'รวม (ชิ้น)', render: (r) => n(r.total_pieces) },
            { label: 'ผู้รับ', key: 'receiver_names' },
            { label: 'ผู้ส่ง', key: 'deliverer_name' },
            { label: 'น้ำหนัก (กก.)', render: (r) => n(Number(r.total_weight_grams) / 1000, 3) },
            { label: 'น้ำหนัก (กรัม)', render: (r) => n(r.total_weight_grams) },
            { label: 'กลุ่มเปราะบาง', render: (r) => n(r.vulnerable_people_count) },
            { label: 'ครัวเรือน', render: (r) => n(r.households_count) },
            { label: 'หมู่บ้าน/ชุมชน', key: 'community_name' },
            { label: 'หมายเหตุ', key: 'note' },
          ]}
          loading={q.loading}
          empty={'ไม่มีข้อมูลในช่วงที่เลือก'}
        />
        <p className="text-[10px] text-slate-400 mt-4">
          แสดงตัวอย่างไม่เกิน 200 แถวจาก {n(rows.length)} แถว · Excel ส่งออกครบตามตัวกรอง · กรณีหลายสาขา
          คนและครัวเรือนแสดงครั้งเดียวต่อการส่งมอบ
        </p>
      </Panel>
    </>
  );
}
