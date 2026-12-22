/**
 * Deterministic validation of flange stud-bolt length data/calculation.
 *
 * Checks ASME B16.5 base dimensions and RF/RTJ stud lengths for Class 150
 * and 300 key sizes, verifies the generated quick-reference table against
 * the calculation engine for every flange type, and exercises invalid inputs.
 *
 * Run: npx tsx scripts/check-flange-bolt-lengths.ts
 */

import {
  calculateFlangeBoltLength,
  quickReferenceTable,
} from '../src/lib/flange-bolt-length-calculations';
import {
  BOLT_FLANGE_TYPES,
  getFlangeBoltBaseData,
} from '../src/data/flange-bolt-lengths';

let failures = 0;

function check(name: string, got: number, expected: number, tol = 1e-9) {
  const ok = Math.abs(got - expected) <= tol;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got}, expected ${expected}`);
}

function checkTrue(name: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`);
}

interface ExpectedCase {
  cls: number;
  nps: number;
  flangeThicknessMm: number;
  boltCount: number;
  studDiaIn: number;
  rfIn: number;
  rtjIn: number;
}

const WN_CASES: ExpectedCase[] = [
  { cls: 150, nps: 0.5, flangeThicknessMm: 9.6,  boltCount: 4,  studDiaIn: 0.5,   rfIn: 2.25, rtjIn: 2.5  },
  { cls: 150, nps: 2,   flangeThicknessMm: 17.5, boltCount: 4,  studDiaIn: 0.625, rfIn: 3.25, rtjIn: 3.5  },
  { cls: 150, nps: 4,   flangeThicknessMm: 22.3, boltCount: 8,  studDiaIn: 0.625, rfIn: 3.75, rtjIn: 4.0  },
  { cls: 150, nps: 6,   flangeThicknessMm: 23.9, boltCount: 8,  studDiaIn: 0.75,  rfIn: 4.0,  rtjIn: 4.25 },
  { cls: 150, nps: 8,   flangeThicknessMm: 27.0, boltCount: 8,  studDiaIn: 0.75,  rfIn: 4.25, rtjIn: 4.5  },
  { cls: 150, nps: 12,  flangeThicknessMm: 30.2, boltCount: 12, studDiaIn: 0.875, rfIn: 4.75, rtjIn: 5.0  },
  { cls: 150, nps: 24,  flangeThicknessMm: 46.1, boltCount: 20, studDiaIn: 1.25,  rfIn: 6.75, rtjIn: 7.0  },
  { cls: 300, nps: 0.5, flangeThicknessMm: 14.3, boltCount: 4,  studDiaIn: 0.5,   rfIn: 2.75, rtjIn: 3.0  },
  { cls: 300, nps: 2,   flangeThicknessMm: 25.4, boltCount: 8,  studDiaIn: 0.625, rfIn: 4.0,  rtjIn: 4.0  },
  { cls: 300, nps: 4,   flangeThicknessMm: 31.8, boltCount: 8,  studDiaIn: 0.75,  rfIn: 4.75, rtjIn: 5.0  },
  { cls: 300, nps: 6,   flangeThicknessMm: 37.3, boltCount: 12, studDiaIn: 0.75,  rfIn: 5.25, rtjIn: 5.25 },
  { cls: 300, nps: 8,   flangeThicknessMm: 41.3, boltCount: 12, studDiaIn: 0.875, rfIn: 5.5,  rtjIn: 5.75 },
  { cls: 300, nps: 12,  flangeThicknessMm: 50.8, boltCount: 12, studDiaIn: 0.875, rfIn: 6.25, rtjIn: 6.5  },
  { cls: 300, nps: 24,  flangeThicknessMm: 69.9, boltCount: 24, studDiaIn: 1.5,   rfIn: 9.25, rtjIn: 9.5  },
];

console.log('--- ASME B16.5 base dimensions + RF/RTJ stud lengths (WN, Class 150/300) ---');
for (const c of WN_CASES) {
  const label = `Class ${c.cls} NPS ${c.nps}"`;
  const base = getFlangeBoltBaseData(c.cls, c.nps, 'WN');
  checkTrue(`${label} base data exists`, !!base);
  if (base) {
    check(`${label} flange thickness (mm)`, base.flangeThicknessMm, c.flangeThicknessMm, 1e-6);
    check(`${label} bolt count`, base.boltCount, c.boltCount, 0);
    check(`${label} stud diameter (in)`, base.studSpec.dIn, c.studDiaIn, 1e-6);
  }

  const rf = calculateFlangeBoltLength({ cls: c.cls, nps: c.nps, flangeType: 'WN', facing: 'RF' });
  const rtj = calculateFlangeBoltLength({ cls: c.cls, nps: c.nps, flangeType: 'WN', facing: 'RTJ' });
  checkTrue(`${label} RF result valid`, rf.valid, rf.reason ?? '');
  checkTrue(`${label} RTJ result valid`, rtj.valid, rtj.reason ?? '');
  if (rf.valid) {
    check(`${label} RF min length (in)`, rf.minLengthIn, c.rfIn, 1e-9);
    check(`${label} RF min length (mm)`, rf.minLengthMm, c.rfIn * 25.4, 0.01);
    checkTrue(`${label} RF raw <= rounded`, rf.rawLengthIn <= rf.minLengthIn + 1e-9);
    checkTrue(`${label} RF rounding < 0.25 in`, rf.minLengthIn - rf.rawLengthIn < 0.25 + 1e-9);
  }
  if (rtj.valid) {
    check(`${label} RTJ min length (in)`, rtj.minLengthIn, c.rtjIn, 1e-9);
    check(`${label} RTJ min length (mm)`, rtj.minLengthMm, c.rtjIn * 25.4, 0.01);
  }
}

console.log('\n--- Quick-reference table vs calculation engine (all flange types) ---');
let checkedRows = 0;
for (const ft of BOLT_FLANGE_TYPES) {
  const table = quickReferenceTable(ft.id);
  checkTrue(`${ft.id} quick-reference table non-empty`, table.length > 0, `${table.length} rows`);
  for (const row of table) {
    checkedRows++;
    const rf = calculateFlangeBoltLength({ cls: row.cls, nps: row.nps, flangeType: ft.id, facing: 'RF' });
    const rtj = calculateFlangeBoltLength({ cls: row.cls, nps: row.nps, flangeType: ft.id, facing: 'RTJ' });
    const ok = rf.valid && rtj.valid
      && Math.abs(rf.minLengthIn - row.rfLengthIn) <= 1e-9
      && Math.abs(rtj.minLengthIn - row.rtjLengthIn) <= 1e-9;
    if (!ok) {
      failures++;
      console.log(`FAIL  table mismatch ${ft.id} Class ${row.cls} NPS ${row.nps}"`);
    }
  }
}
checkTrue('quick-reference rows checked', checkedRows > 0, `${checkedRows} rows`);

console.log('\n--- Required Class/NPS coverage in WN quick-reference table ---');
const wnTable = quickReferenceTable('WN');
for (const cls of [150, 300]) {
  for (const nps of [0.5, 2, 4, 6, 8, 12, 24]) {
    const found = wnTable.some((r) => r.cls === cls && Math.abs(r.nps - nps) < 1e-9);
    checkTrue(`WN table covers Class ${cls} NPS ${nps}"`, found);
  }
}

console.log('\n--- Invalid inputs return actionable errors ---');
const invalidInputs: { name: string; input: Parameters<typeof calculateFlangeBoltLength>[0] }[] = [
  { name: 'Class 2500 NPS 14', input: { cls: 2500, nps: 14, flangeType: 'WN', facing: 'RF' } },
  { name: 'Class 900 NPS 3-1/2', input: { cls: 900, nps: 3.5, flangeType: 'WN', facing: 'RF' } },
  { name: 'negative gasket thickness', input: { cls: 150, nps: 2, flangeType: 'WN', facing: 'RF', gasketThicknessMm: -1 } },
  { name: 'zero nut height', input: { cls: 150, nps: 2, flangeType: 'WN', facing: 'RF', nutHeightMm: 0 } },
];
for (const t of invalidInputs) {
  const r = calculateFlangeBoltLength(t.input);
  checkTrue(`${t.name} is invalid with reason`, !r.valid && !!r.reason, r.reason ?? 'no reason');
}

console.log('\n--- Optional override sanity ---');
const baseCalc = calculateFlangeBoltLength({ cls: 150, nps: 2, flangeType: 'WN', facing: 'RF' });
const thickCalc = calculateFlangeBoltLength({ cls: 150, nps: 2, flangeType: 'WN', facing: 'RF', gasketThicknessMm: 10 });
checkTrue(
  'gasket override is accepted and increases raw length',
  baseCalc.valid && thickCalc.valid && thickCalc.gasketThicknessMm === 10 && thickCalc.rawLengthMm > baseCalc.rawLengthMm
);

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
