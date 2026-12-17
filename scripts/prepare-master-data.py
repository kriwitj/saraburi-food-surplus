"""Extract the supplied branch workbook and verified public area snapshots.
Requires openpyxl only for reading the source workbook. Does not modify it.
"""
import hashlib
import json
import sys
import math
from pathlib import Path
from collections import Counter
import openpyxl

root = Path(__file__).resolve().parents[1]
workbook = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / 'ร้านสระบุรี.xlsx'
source = json.loads((root / 'db/data/saraburi-administrative-source.json').read_text(encoding='utf-8'))[0]
villages = json.loads((root / 'db/data/dopa-saraburi.raw.json').read_text(encoding='utf-8-sig'))
districts = [{'id': int(d['id']) - 1900, 'code': str(d['id']), 'name': d['name']['th']} for d in source['districts']]
district_lookup = {d['name']: d['id'] for d in districts}
subdistricts = [{'code': str(s['id']), 'districtId': int(d['id']) - 1900, 'name': s['name']['th']} for d in source['districts'] for s in d['sub_districts']]
sub_lookup = {s['code']: s for s in subdistricts}
def coordinate(value, minimum, maximum):
    try:
        number = float(value)
        return number if math.isfinite(number) and minimum <= number <= maximum and number != 0 else None
    except (ValueError, TypeError):
        return None

communities = []
for row in villages:
    assert row['pcode'] == '19'
    sub = sub_lookup[row['tcode'][:6]]
    assert row['tname'] == sub['name'] and int(row['acode']) - 1900 == sub['districtId']
    # The source contains villages AND urban communities; never infer a village number from its code.
    communities.append({'code': row['mcode'], 'subdistrictCode': row['tcode'][:6], 'name': row['mname'], 'latitude': coordinate(row.get('lat'), -90, 90), 'longitude': coordinate(row.get('long'), -180, 180), 'label': f"{row['mname']} (รหัส {row['mcode']}) ต.{row['tname']} อ.{row['aname']}"})
branches = []
for index, row in enumerate(openpyxl.load_workbook(workbook, read_only=True, data_only=True).active.values):
    if index == 0 or not row[0]:
        continue
    code, name, road, subname, district, province = row
    assert province == 'สระบุรี'
    district_id = district_lookup[district.strip()]
    sub = next((s for s in subdistricts if s['districtId'] == district_id and s['name'] == subname.strip()), None)
    if not sub:
        raise ValueError(f'Unmatched branch subdistrict at Excel row {index + 1}: {code}')
    branches.append({'code': str(int(code)), 'name': name.strip(), 'districtId': district_id, 'subdistrictCode': sub['code'], 'sourceRow': index + 1})
assert len(districts) == 13 and len(subdistricts) == 111
assert len({c['code'] for c in communities}) == len(communities)
assert len({b['code'] for b in branches}) == len(branches)
output = {
    'sources': {
        'branches': {'file': workbook.name, 'sheet': 'Sheet2', 'sha256': hashlib.sha256(workbook.read_bytes()).hexdigest(), 'count': len(branches), 'selectionStatus': 'Registry uses all 109 source rows; do not automatically reduce to the 104-branch project target'},
        'areas': {'url': 'https://github.com/kongvut/thai-province-data', 'license': 'MIT', 'retrieved': '2026-12-12'},
        'communities': {'url': 'https://gdcatalog.go.th/dataset/gdpublish-114/resource/24a212e6-03b8-4d6c-b66f-6772d3bcba64', 'download': 'https://catalog.dopa.go.th/dataset/975f7521-51b6-4983-811f-788b809f84e3/resource/76ba68e2-1a56-44ec-8891-f04658578069/download/untitled.json', 'license': 'Open Data Common (catalog metadata)', 'retrieved': '2026-12-12', 'note': 'Snapshot of villages/urban communities; not a certification of current registry completeness.'}
    },
    'districts': districts, 'subdistricts': subdistricts,
    'communities': sorted(communities, key=lambda x: x['code']), 'branches': branches
}
(root / 'db/data/master-data.json').write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'districts': len(districts), 'subdistricts': len(subdistricts), 'communities': len(communities), 'branches': len(branches), 'branchesByDistrict': dict(Counter(b['districtId'] for b in branches))}))
