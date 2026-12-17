import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('master data reconciles branch workbook and both administrative sources without invented areas', async () => {
  const data = JSON.parse(await readFile('db/data/master-data.json', 'utf8'));
  assert.equal(data.districts.length, 13); assert.equal(data.subdistricts.length, 111);
  assert.equal(data.communities.length, 1068); assert.equal(data.branches.length, 108);
  assert.equal(new Set(data.branches.map(b => b.code)).size, 108);
  assert.equal(new Set(data.communities.map(c => c.code)).size, 1068);
  assert.equal(new Set(data.branches.map(b => b.districtId)).size, 13);
  assert.deepEqual(data.sources.branches.inactiveCodes, ['1118']);
  assert.ok(data.branches.every(branch => branch.status === 'เปิดใช้งาน' && branch.latitude !== null && branch.longitude !== null));
  const subs = new Map(data.subdistricts.map(s => [s.code, s]));
  for (const b of data.branches) assert.equal(subs.get(b.subdistrictCode)?.districtId, b.districtId);
  for (const c of data.communities) { assert.ok(subs.has(c.subdistrictCode)); assert.ok(c.name.trim()); }
});
