import { NextResponse } from 'next/server';
import { apiError, getActiveUser } from '@/lib/auth';
import { listProvincialReport } from '@/lib/store';

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET() {
  try {
  const user = await getActiveUser();
  const reports = await listProvincialReport(user);

  const headers = [
    'รหัสรายการ',
    'วัน/เดือน/ปี',
    'อำเภอ',
    'สาขา 7-Eleven',
    'ผลิตภัณฑ์นม (กรัม)',
    'ผลิตภัณฑ์เบเกอรี่ (กรัม)',
    'เครื่องดื่ม (กรัม)',
    'ผลิตภัณฑ์จากสัตว์ (กรัม)',
    'ผัก/ผลไม้ (กรัม)',
    'อื่นๆ (กรัม)',
    'กากกาแฟ (กรัม)',
    'รวมจำนวน (ชิ้น)',
    'น้ำหนักรวม (กรัม)',
    'น้ำหนักรวม (กก.)',
    'ลดก๊าซเรือนกระจก (kgCO2e)',
    'ผู้รับ',
    'ผู้ส่ง',
    'กลุ่มเปราะบาง (คน)',
    'จำนวนครัวเรือน',
    'ชื่อชุมชน/หมู่บ้าน/ตำบล',
    'หมายเหตุ',
  ];

  const rows = reports.map((r) =>
    [
      r.deliveryCode,
      r.date,
      r.districtName,
      r.branch,
      r.weights.dairy,
      r.weights.bakery,
      r.weights.beverage,
      r.weights.meat,
      r.weights.produce,
      r.weights.other,
      r.weights.coffee,
      r.totalPieces,
      r.totalWeight,
      r.totalWeightKg,
      r.co2SavedKg,
      r.receiver,
      r.deliverer,
      r.vulnerablePeople,
      r.households,
      r.community,
      r.note,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'attachment; filename="Saraburi_Food_Surplus_Report.csv"',
    },
  });
  } catch (err) { return apiError(err, 503); }
}
