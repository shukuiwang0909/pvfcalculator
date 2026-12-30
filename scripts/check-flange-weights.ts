/**
 * Deterministic weight checks for src/lib/flange-calculations.ts.
 *
 * Run: node --experimental-strip-types scripts/check-flange-weights.ts
 *
 * References:
 *  - Dimensions: ASME B16.5-2020 Tables 8 (WN), 9 (SO/SW/THD/LJ), 16 (BL),
 *    decoded in src/data/flange-dimensions.ts — never derived at runtime.
 *  - Blind flange chart values: published ASME B16.5 blind-flange catalog
 *    weights (Class 150/300, carbon steel, NPS 1/2"-24").
 *  - 4" Class 150 WN RF: published manufacturer chart values span ~16-19 lb;
 *    the geometric minimum-material model lands at the low end of that range,
 *    so the documented tolerance here is ±15% against 16 lb (the low end).
 *  - Unit conversion: 1 lb = 0.45359237 kg (exact, NIST).
 */

import {
  computeFlangeWeight,
  computeCustomFlangeWeight,
  plateApproximationKg,
} from '../src/lib/flange-calculations';
import { NPS_LIST, CLASS_DATA } from '../src/data/flange-dimensions';

const LB_IN_KG = 0.45359237; // exact

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail = ''): void {
  if (condition) {
    passed++;
    console.log(`ok   ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function near(actual: number, expected: number, tolPct: number): boolean {
  return Math.abs(actual - expected) / Math.abs(expected) <= tolPct / 100;
}

// ---------------------------------------------------------------------------
// 1. All six flange types compute a finite lb + kg result (carbon steel A105)
// ---------------------------------------------------------------------------
const sixTypes: [string, number, number][] = [
  ['WN', 4, 150],
  ['SO', 4, 150],
  ['SW', 2, 300],
  ['LJ', 4, 150],
  ['THD', 2, 150],
  ['BL', 6, 300],
];
for (const [type, nps, cls] of sixTypes) {
  const r = computeFlangeWeight(type as any, cls, nps, 7850);
  const lbExact = r.weightLb * LB_IN_KG;
  check(
    `${type} ${nps}" ${cls}# produces finite lb + kg`,
    r.valid &&
      Number.isFinite(r.weightKg) &&
      r.weightKg > 0 &&
      Number.isFinite(r.weightLb) &&
      r.weightLb > 0 &&
      Math.abs(lbExact - r.weightKg) / r.weightKg < 1e-9,
    `${r.weightKg.toFixed(3)} kg / ${r.weightLb.toFixed(3)} lb (lb→kg exact: ${lbExact.toFixed(3)})`
  );
}

// LJ loose flange must use the pipe-OD bore (larger than the SO/THD bore)
const lj4 = computeFlangeWeight('LJ', 150, 4, 7850);
const so4 = computeFlangeWeight('SO', 150, 4, 7850);
const pipe4 = NPS_LIST.find((n) => n.nps === 4)!;
check(
  'LJ 4" 150# bore equals pipe OD (B16.5 loose-flange bore)',
  lj4.valid && lj4.dims.bore === pipe4.pipeOd,
  `bore ${lj4.dims.bore} mm = pipe OD ${pipe4.pipeOd} mm`
);
check(
  'LJ 4" 150# weight >= SO 4" 150# weight (larger bore flanges)',
  lj4.weightKg >= so4.weightKg,
  `LJ ${lj4.weightKg.toFixed(3)} kg vs SO ${so4.weightKg.toFixed(3)} kg`
);

// ---------------------------------------------------------------------------
// 2. Worked example: 4" Class 150 weld neck vs published chart value
//    ASME B16.5-2020 Table 8 dims: OD 228.6, C 22.3, X 135, Y 30, RF 157.2.
//    Geometric model: ring + tapered hub (frustum) + raised face = 7.10 kg.
// ---------------------------------------------------------------------------
const wn4 = computeFlangeWeight('WN', 150, 4, 7850);
const PUBLISHED_WN4_150_LB = 16; // low end of the published 16-19 lb catalog range
const WN4_TOL_PCT = 15; // documented: geometric minimum-material vs catalog range
check(
  'WN 4" 150# matches published chart value within documented tolerance',
  wn4.valid && near(wn4.weightLb, PUBLISHED_WN4_150_LB, WN4_TOL_PCT),
  `calc ${wn4.weightLb.toFixed(2)} lb vs published ~${PUBLISHED_WN4_150_LB} lb ` +
    `(±${WN4_TOL_PCT}%, catalog range 16-19 lb; dims per ASME B16.5-2020 Table 8)`
);
check(
  'WN 4" 150# kg matches lb via exact factor',
  wn4.valid && near(wn4.weightKg, wn4.weightLb * LB_IN_KG, 1e-6),
  `${wn4.weightKg.toFixed(3)} kg`
);

// ---------------------------------------------------------------------------
// 3. Blind flange weight chart (NPS 1/2"-24", Class 150 & 300) — every row
//    must produce a result, and lb must equal kg / 0.45359237 exactly.
// ---------------------------------------------------------------------------
for (const cls of [150, 300]) {
  const cd = CLASS_DATA[cls];
  for (const nps of cd.validNps) {
    const r = computeFlangeWeight('BL', cls, nps, 7850);
    check(
      `BL chart ${r.npsLabel || nps}" ${cls}# row available`,
      r.valid && Number.isFinite(r.weightKg) && r.weightKg > 0,
      r.valid ? `${r.weightLb.toFixed(1)} lb` : `error: ${r.error}`
    );
    if (r.valid) {
      check(
        `BL chart ${r.npsLabel || nps}" ${cls}# lb/kg conversion exact`,
        Math.abs(r.weightLb * LB_IN_KG - r.weightKg) / r.weightKg < 1e-9
      );
    }
  }
}

// Blind chart spot checks against published catalog weights (±5%)
const blindCatalog: [number, number, number][] = [
  // nps, class, published lb
  [2, 150, 6.0],
  [6, 150, 36.5],
  [12, 150, 156.0],
  [24, 150, 641.0],
  [2, 300, 8.5],
  [12, 300, 200.0],
];
for (const [nps, cls, publishedLb] of blindCatalog) {
  const r = computeFlangeWeight('BL', cls, nps, 7850);
  check(
    `BL ${nps}" ${cls}# within ±5% of published ${publishedLb} lb`,
    r.valid && near(r.weightLb, publishedLb, 5),
    `calc ${r.weightLb.toFixed(1)} lb vs published ~${publishedLb} lb`
  );
}

// ---------------------------------------------------------------------------
// 4. Geometry model ≠ flat-plate approximation for WN (acceptance: > 20%)
// ---------------------------------------------------------------------------
const wn24Kg = computeFlangeWeight('WN', 150, 24, 7850).weightKg;
const plate24Kg = plateApproximationKg('WN', 150, 24, 7850);
const geoDiffPct = ((wn24Kg - plate24Kg) / plate24Kg) * 100;
check(
  'WN 24" 150# geometric model differs from plate approximation by > 20%',
  geoDiffPct > 20,
  `geo ${wn24Kg.toFixed(1)} kg vs plate ${plate24Kg.toFixed(1)} kg (+${geoDiffPct.toFixed(0)}%)`
);
check('WN 24" 150# near spec reference ~126 kg (±5%)', near(wn24Kg, 126, 5), `${wn24Kg.toFixed(1)} kg`);

// ---------------------------------------------------------------------------
// 5. Missing / unknown inputs must produce NO derived result
// ---------------------------------------------------------------------------
// Unsupported size/class combination (NPS 3-1/2 has no Class 900 entry)
const badCombo = computeFlangeWeight('WN', 900, 3.5, 7850);
check(
  'WN 3-1/2" 900# (no B16.5 entry) returns no result',
  !badCombo.valid && badCombo.weightKg === 0 && badCombo.weightLb === 0 && badCombo.errorCode === 'unsupported_size_class',
  badCombo.error
);

// Class 2500 has no NPS 24 entry — must not fabricate a weight
const bad2500 = computeFlangeWeight('BL', 2500, 24, 7850);
check(
  'BL 24" 2500# (outside class coverage) returns no result',
  !bad2500.valid && bad2500.weightKg === 0 && bad2500.errorCode === 'unsupported_size_class',
  bad2500.error
);

// Custom flange with missing hub dimensions — no derived weight
const missingHub = computeCustomFlangeWeight(
  'WN',
  { od: 150, t: 20 },
  7850
);
check(
  'custom WN missing bore/x/y returns no result (missing_dimension)',
  !missingHub.valid &&
    missingHub.weightKg === 0 &&
    missingHub.weightLb === 0 &&
    missingHub.errorCode === 'missing_dimension',
  missingHub.error ?? ''
);

// Empty-string inputs (form fields cleared) are treated as missing
const emptyField = computeCustomFlangeWeight('SO', { od: '150', t: '', bore: 100, x: 90, y: 25 }, 7850);
check(
  'custom SO with blank thickness returns no result',
  !emptyField.valid && emptyField.weightKg === 0 && emptyField.errorCode === 'missing_dimension',
  emptyField.error ?? ''
);

// Non-numeric input must not yield NaN
const nanInput = computeCustomFlangeWeight('BL', { od: 'abc', t: 20 }, 7850);
check(
  'custom BL with non-numeric od returns no result (not NaN)',
  !nanInput.valid &&
    nanInput.weightKg === 0 &&
    !Number.isNaN(nanInput.weightKg) &&
    nanInput.errorCode === 'non_numeric_dimension',
  nanInput.error ?? ''
);

// Unknown material id must not produce a weight
const badMaterial = computeFlangeWeight('WN', 150, 4, 'no-such-material');
check(
  'unknown material id returns no result',
  !badMaterial.valid && badMaterial.weightKg === 0 && badMaterial.errorCode === 'unknown_material',
  badMaterial.error ?? ''
);

// ---------------------------------------------------------------------------
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
