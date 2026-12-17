import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';

const file = process.argv[2];
if (!file) throw new Error('Provide the path to the API branch workbook.');
const manifest = new URL('../db/data/master-data.json', import.meta.url);
const data = JSON.parse(await readFile(manifest, 'utf8'));
const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(file);
const sheet = workbook.getWorksheet('ข้อมูลสาขา_7-11_ทั้งหมด');
if (sheet?.getCell('R4').text.trim() !== 'สถานะในโครงการ') throw new Error('Unexpected branch workbook layout.');

const counts = {};
const seen = new Set();
const branches = [];
const inactiveCodes = [];
for (let sourceRow = 5; sourceRow <= sheet.rowCount; sourceRow++) {
  const row = sheet.getRow(sourceRow);
  const text = column => row.getCell(column).text.trim();
  const sourceCode = text(2);
  if (!sourceCode && !text(18)) continue;
  if (!/^\d{5}$/.test(sourceCode)) throw new Error(`Invalid branch code at row ${sourceRow}`);
  const code = String(Number(sourceCode));
  if (seen.has(code)) throw new Error(`Duplicate branch code ${sourceCode}`);
  seen.add(code);
  const status = text(18);
  counts[status] = (counts[status] ?? 0) + 1;
  if (text(8) === 'สระบุรี' && status === 'ปิดใช้งาน (ปิดถาวร)') inactiveCodes.push(code);
  if (status !== 'เปิดใช้งาน' || text(8) !== 'สระบุรี') continue;

  const district = data.districts.find(item => 'อ.' + item.name === text(6));
  const subdistrict = data.subdistricts.find(item => item.districtId === district?.id && 'ต.' + item.name === text(7));
  if (!subdistrict || !text(4)) throw new Error(`Unmatched branch at row ${sourceRow}: ${sourceCode}`);
  const lat = row.getCell(11).value;
  const lng = row.getCell(12).value;
  const coordinates = typeof lat === 'number' && typeof lng === 'number' && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const phone = text(14)
    .split(',')
    .map(number => number.trim().replace(/[ ()-]/g, ''))
    .find(number => /^\+?\d{8,15}$/.test(number)) ?? null;
  branches.push({
    code,
    sourceCode,
    name: text(4),
    districtId: district.id,
    subdistrictCode: subdistrict.code,
    sourceRow,
    status,
    latitude: coordinates ? lat : null,
    longitude: coordinates ? lng : null,
    googleMapsUrl: coordinates ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null,
    phone,
  });
}
if (!branches.length) throw new Error('No active Saraburi branches found.');
data.branches = branches;
data.sources.branches = {
  file: basename(file),
  sheet: sheet.name,
  sha256: createHash('sha256').update(await readFile(file)).digest('hex'),
  count: branches.length,
  selectionStatus: 'เปิดใช้งาน',
  statusCounts: counts,
  inactiveCodes,
};
await writeFile(manifest, JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ active: branches.length, districts: new Set(branches.map(b => b.districtId)).size, counts, inactiveCodes }));
