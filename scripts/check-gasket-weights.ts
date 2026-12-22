import {
  GASKET_MATERIALS,
  NON_METALLIC_ROWS,
  RING_JOINT_ROWS,
  SPIRAL_WOUND_ROWS,
  SPIRAL_WOUND_INNER_RING_THICKNESS_MM,
  SPIRAL_WOUND_OUTER_RING_THICKNESS_MM,
  SPIRAL_WOUND_WINDING_THICKNESS_MM,
  getNonMetallicRow,
  getRingJointRow,
  getSpiralWoundRow,
} from '../src/data/gasket-dimensions';
import {
  KG_TO_LB,
  LB_TO_KG,
  RING_JOINT_SECTION_FACTORS,
  SPIRAL_WOUND_METAL_FRACTION,
  computeGasketWeight,
  convertWeight,
  toWeightUnit,
  type GasketSelection,
  type GasketWeightOk,
  type GasketWeightResult,
} from '../src/lib/gasket-weight-calculations';

let checks = 0;
const failures: string[] = [];

function ok(label: string, pass: boolean, detail: string): void {
  checks += 1;
  if (!pass) failures.push(`${label} — ${detail}`);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}: ${detail}`);
}

function equal(label: string, actual: unknown, expected: unknown): void {
  ok(label, actual === expected, `got ${String(actual)}, expected ${String(expected)}`);
}

function close(label: string, actual: number, expected: number, relTol: number): void {
  const limit = Math.max(Math.abs(expected), 1e-9) * relTol;
  const pass = Number.isFinite(actual) && Math.abs(actual - expected) <= limit;
  ok(label, pass, `got ${actual.toFixed(6)}, expected ${expected.toFixed(6)} (±${(relTol * 100).toFixed(4)}%)`);
}

function requireRow<T>(label: string, row: T | null): T {
  if (row === null) {
    ok(label, false, 'dataset row missing');
    throw new Error(`Missing dataset row: ${label}`);
  }
  return row;
}

function unwrap(label: string, result: GasketWeightResult): GasketWeightOk {
  if (!result.ok) {
    ok(label, false, result.error);
    throw new Error(`${label}: ${result.error}`);
  }
  return result;
}

/** Annulus volume in mm³ — written out here so the checks are independent of src/lib. */
const annulus = (id: number, od: number, t: number): number => (Math.PI / 4) * (od * od - id * id) * t;

/* ================================================================== */
console.log('=== 1. Dataset spot checks (ASME B16.20 / B16.21 values) ===');

const sw150_2 = requireRow('spiral wound 150# 2"', getSpiralWoundRow(150, 2));
equal('SW 150# 2" winding ID (mm)', sw150_2.windingId, 61.9);
equal('SW 150# 2" winding OD (mm)', sw150_2.windingOd, 84.1);
equal('SW 150# 2" inner ring ID (mm)', sw150_2.innerRingId, 54.1);
equal('SW 150# 2" outer ring OD (mm)', sw150_2.outerRingOd, 101.6);

const sw300_4 = requireRow('spiral wound 300# 4"', getSpiralWoundRow(300, 4));
equal('SW 300# 4" winding ID (mm)', sw300_4.windingId, 115.9);
equal('SW 300# 4" winding OD (mm)', sw300_4.windingOd, 144.5);
equal('SW 300# 4" inner ring ID (mm)', sw300_4.innerRingId, 103.9);
equal('SW 300# 4" outer ring OD (mm)', sw300_4.outerRingOd, 177.8);

const sw600_6 = requireRow('spiral wound 600# 6"', getSpiralWoundRow(600, 6));
equal('SW 600# 6" winding OD (mm)', sw600_6.windingOd, 208.1);
equal('SW 600# 6" outer ring OD (mm)', sw600_6.outerRingOd, 260.3);

const sw2500_2 = requireRow('spiral wound 2500# 2"', getSpiralWoundRow(2500, 2));
equal('SW 2500# 2" winding OD (mm)', sw2500_2.windingOd, 93.9);
equal('SW 2500# 2" outer ring OD (mm)', sw2500_2.outerRingOd, 142.8);

const rx23 = requireRow('ring joint RX23', getRingJointRow('rx-23'));
equal('RX23 pitch diameter (mm)', rx23.pitchDiameter, 82.6);
equal('RX23 width A (mm)', rx23.ringWidth, 10.3);
equal('RX23 height H (mm)', rx23.ringHeight, 15.9);

const bx156 = requireRow('ring joint BX156', getRingJointRow('BX156'));
equal('BX156 pitch diameter (mm)', bx156.pitchDiameter, 158.8);
equal('BX156 width A (mm)', bx156.ringWidth, 12.7);
equal('BX156 height H (mm)', bx156.ringHeight, 19.1);

const ff150_4 = requireRow('non-metallic FF 150# 4"', getNonMetallicRow('FF', 150, 4));
equal('FF 150# 4" inner diameter (mm)', ff150_4.innerDiameter, 102.3);
equal('FF 150# 4" outer diameter (mm)', ff150_4.outerDiameter, 228.4);
equal('FF 150# 4" thickness (mm)', ff150_4.thickness, 1.6);

const rf300_6 = requireRow('non-metallic RF 300# 6"', getNonMetallicRow('RF', 300, 6));
equal('RF 300# 6" inner diameter (mm)', rf300_6.innerDiameter, 169.9);
equal('RF 300# 6" outer diameter (mm)', rf300_6.outerDiameter, 214.3);

/* Structural sanity across every tabulated row ---------------------------- */
let swOrdered = true;
for (const row of SPIRAL_WOUND_ROWS) {
  if (!(row.innerRingId > 0 && row.innerRingId < row.windingId && row.windingId < row.windingOd && row.windingOd < row.outerRingOd)) {
    swOrdered = false;
    failures.push(`spiral wound row out of order: Class ${row.pressureClass} NPS ${row.npsLabel}`);
  }
}
ok('all spiral wound rows are ordered (IR ID < winding ID < winding OD < OR OD)', swOrdered, `${SPIRAL_WOUND_ROWS.length} rows`);

let rjValid = true;
for (const row of RING_JOINT_ROWS) {
  if (!(row.pitchDiameter > row.ringWidth && row.ringWidth > 0 && row.ringHeight > 0)) {
    rjValid = false;
    failures.push(`ring joint row invalid: ${row.ringNo}`);
  }
}
ok('all ring joint rows have P > A > 0 and H > 0', rjValid, `${RING_JOINT_ROWS.length} rows`);

let nmValid = true;
for (const row of NON_METALLIC_ROWS) {
  if (!(row.innerDiameter > 0 && row.outerDiameter > row.innerDiameter && row.thickness > 0)) {
    nmValid = false;
    failures.push(`non-metallic row invalid: ${row.style} ${row.pressureClass}# ${row.npsLabel}`);
  }
}
ok('all non-metallic rows have 0 < ID < OD and thickness > 0', nmValid, `${NON_METALLIC_ROWS.length} rows`);

const ptfeDensity = GASKET_MATERIALS.find((m) => m.id === 'ptfe')?.density ?? 0;
equal('PTFE density (kg/m³)', ptfeDensity, 2200);
const ss304Density = GASKET_MATERIALS.find((m) => m.id === 'ss304')?.density ?? 0;
const ss316Density = GASKET_MATERIALS.find((m) => m.id === 'ss316')?.density ?? 0;
equal('304 density (kg/m³)', ss304Density, 8000);
equal('316 density (kg/m³)', ss316Density, 7980);

/* ================================================================== */
console.log('');
console.log('=== 2. Geometry weight checks against an independent formula ===');

const swSel: GasketSelection = {
  family: 'spiral-wound',
  style: 'CGIO',
  pressureClass: 150,
  nps: 2,
  material: 'cs',
  quantity: 12,
  unit: 'kg',
};
const swRes = unwrap('spiral wound CGI/O 150# 2" cs', computeGasketWeight(swSel));
const swExpectedKg =
  (annulus(sw150_2.windingId, sw150_2.windingOd, SPIRAL_WOUND_WINDING_THICKNESS_MM) * SPIRAL_WOUND_METAL_FRACTION +
    annulus(sw150_2.innerRingId, sw150_2.windingId, SPIRAL_WOUND_INNER_RING_THICKNESS_MM) +
    annulus(sw150_2.windingOd, sw150_2.outerRingOd, SPIRAL_WOUND_OUTER_RING_THICKNESS_MM)) *
  7850e-9;
close('SW 150# 2" CGI/O cs piece weight (kg)', swRes.unitWeightKg, swExpectedKg, 1e-9);
close('SW 150# 2" CGI/O cs batch weight x12 (kg)', swRes.batchWeightKg, swExpectedKg * 12, 1e-9);
close('SW 150# 2" CGI/O cs piece weight (lb)', swRes.unitWeightLb, swExpectedKg * KG_TO_LB, 1e-9);
equal('SW 150# 2" CGI/O has 3 components', swRes.components.length, 3);

const sw300Sel: GasketSelection = {
  family: 'spiral-wound',
  style: 'CGIO',
  pressureClass: 'Class 300',
  nps: '4"',
  material: 'ss304',
  quantity: 1,
};
const sw300Res = unwrap('spiral wound CGI/O 300# 4" ss304', computeGasketWeight(sw300Sel));
const sw300ExpectedKg =
  (annulus(sw300_4.windingId, sw300_4.windingOd, SPIRAL_WOUND_WINDING_THICKNESS_MM) * SPIRAL_WOUND_METAL_FRACTION +
    annulus(sw300_4.innerRingId, sw300_4.windingId, SPIRAL_WOUND_INNER_RING_THICKNESS_MM) +
    annulus(sw300_4.windingOd, sw300_4.outerRingOd, SPIRAL_WOUND_OUTER_RING_THICKNESS_MM)) *
  ss304Density * 1e-9;
close('SW 300# 4" CGI/O ss304 piece weight (kg)', sw300Res.unitWeightKg, sw300ExpectedKg, 1e-9);

const rjSel: GasketSelection = {
  family: 'ring-joint',
  ringNo: 'rx-23',
  shape: 'octagonal',
  material: 'ss316',
  quantity: 4,
  unit: 'lb',
};
const rjRes = unwrap('ring joint RX23 octagonal ss316', computeGasketWeight(rjSel));
const rjExpectedKg =
  Math.PI * rx23.pitchDiameter * rx23.ringWidth * rx23.ringHeight * RING_JOINT_SECTION_FACTORS.octagonal * ss316Density * 1e-9;
close('RX23 octagonal ss316 piece weight (kg)', rjRes.unitWeightKg, rjExpectedKg, 1e-9);
close('RX23 octagonal ss316 piece weight shown in lb', rjRes.unitWeight, rjExpectedKg * KG_TO_LB, 1e-9);
close('RX23 octagonal ss316 batch x4 (lb)', rjRes.batchWeight, rjExpectedKg * KG_TO_LB * 4, 1e-9);
equal('RX23 envelope ID (mm)', rjRes.dimensions.innerDiameterMm, 82.6 - 10.3);
equal('RX23 envelope OD (mm)', rjRes.dimensions.outerDiameterMm, 82.6 + 10.3);

const rjOvalRes = unwrap(
  'ring joint RX23 oval ss316',
  computeGasketWeight({ family: 'ring-joint', ringNo: 'RX23', shape: 'oval', material: 'ss316', quantity: 1 })
);
close(
  'oval / octagonal weight ratio equals section factor ratio',
  rjOvalRes.unitWeightKg / rjRes.unitWeightKg,
  RING_JOINT_SECTION_FACTORS.oval / RING_JOINT_SECTION_FACTORS.octagonal,
  1e-9
);

const bxSel: GasketSelection = {
  family: 'ring-joint',
  ringNo: 'BX156',
  material: 'cs',
  quantity: 1,
};
const bxRes = unwrap('ring joint BX156 octagonal cs', computeGasketWeight(bxSel));
const bxExpectedKg =
  Math.PI * bx156.pitchDiameter * bx156.ringWidth * bx156.ringHeight * RING_JOINT_SECTION_FACTORS.octagonal * 7850e-9;
close('BX156 octagonal cs piece weight (kg)', bxRes.unitWeightKg, bxExpectedKg, 1e-9);

const nmSel: GasketSelection = {
  family: 'non-metallic',
  style: 'FF',
  pressureClass: 'Class 150',
  nps: '4"',
  material: 'ptfe',
  quantity: 10,
  unit: 'kg',
};
const nmRes = unwrap('non-metallic FF 150# 4" PTFE', computeGasketWeight(nmSel));
const nmExpectedKg = annulus(ff150_4.innerDiameter, ff150_4.outerDiameter, ff150_4.thickness) * ptfeDensity * 1e-9;
close('FF 150# 4" PTFE piece weight (kg)', nmRes.unitWeightKg, nmExpectedKg, 1e-9);
close('FF 150# 4" PTFE batch weight x10 (kg)', nmRes.batchWeightKg, nmExpectedKg * 10, 1e-9);

const nmThickRes = unwrap(
  'non-metallic FF 150# 4" PTFE 3.2 mm',
  computeGasketWeight({ family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 4, material: 'ptfe', quantity: 1, thickness: 3.2 })
);
close('thickness override 3.2 mm doubles the weight', nmThickRes.unitWeightKg, nmExpectedKg * 2, 1e-9);

const nmRfRes = unwrap(
  'non-metallic RF 300# 6" fibre',
  computeGasketWeight({ family: 'non-metallic', style: 'RF', pressureClass: 300, nps: 6, material: 'fibre', quantity: 1 })
);
const nmRfExpectedKg = annulus(rf300_6.innerDiameter, rf300_6.outerDiameter, rf300_6.thickness) * 1900e-9;
close('RF 300# 6" CNAF fibre piece weight (kg)', nmRfRes.unitWeightKg, nmRfExpectedKg, 1e-9);

/* ================================================================== */
console.log('');
console.log('=== 3. Style, material and unit behaviour ===');

const styleSel = (style: string): GasketSelection => ({
  family: 'spiral-wound',
  style,
  pressureClass: 300,
  nps: 4,
  material: 'ss304',
  quantity: 1,
});
const cgRes = unwrap('spiral wound CG 300# 4"', computeGasketWeight(styleSel('CG')));
const cgiRes = unwrap('spiral wound CGI 300# 4"', computeGasketWeight(styleSel('CGI')));
const cgoRes = unwrap('spiral wound CGO 300# 4"', computeGasketWeight(styleSel('CGO')));
const cgioRes = unwrap('spiral wound CGI/O 300# 4"', computeGasketWeight(styleSel('CGIO')));
ok(
  'CG < CGI < CGI/O (inner ring adds weight)',
  cgRes.unitWeightKg < cgiRes.unitWeightKg && cgiRes.unitWeightKg < cgioRes.unitWeightKg,
  `${cgRes.unitWeightKg.toFixed(4)} < ${cgiRes.unitWeightKg.toFixed(4)} < ${cgioRes.unitWeightKg.toFixed(4)} kg`
);
ok(
  'CG < CGO < CGI/O (outer ring adds weight)',
  cgRes.unitWeightKg < cgoRes.unitWeightKg && cgoRes.unitWeightKg < cgioRes.unitWeightKg,
  `${cgRes.unitWeightKg.toFixed(4)} < ${cgoRes.unitWeightKg.toFixed(4)} < ${cgioRes.unitWeightKg.toFixed(4)} kg`
);
equal('CG has a single component', cgRes.components.length, 1);
equal('CGI has two components', cgiRes.components.length, 2);
equal('CGO has two components', cgoRes.components.length, 2);
equal('CGI/O has three components', cgioRes.components.length, 3);

const irAlias = unwrap('spiral wound IR alias', computeGasketWeight(styleSel('IR')));
close('style alias IR == CGI', irAlias.unitWeightKg, cgiRes.unitWeightKg, 1e-12);
const orAlias = unwrap('spiral wound OR alias', computeGasketWeight(styleSel('OR')));
close('style alias OR == CGO', orAlias.unitWeightKg, cgoRes.unitWeightKg, 1e-12);

const ss316Style = unwrap(
  'spiral wound CGI 300# 4" ss316',
  computeGasketWeight({ family: 'spiral-wound', style: 'CGI', pressureClass: 300, nps: '4', material: 'ss316', quantity: 1 })
);
close(
  '304 -> 316 scaling follows density ratio',
  ss316Style.unitWeightKg / cgiRes.unitWeightKg,
  ss316Density / ss304Density,
  1e-9
);

close('convertWeight 1 kg -> lb', convertWeight(1, 'kg', 'lb'), KG_TO_LB, 1e-12);
close('convertWeight 1 lb -> kg', convertWeight(1, 'lb', 'kg'), LB_TO_KG, 1e-12);
close('convertWeight round trip 37.5 kg', convertWeight(convertWeight(37.5, 'kg', 'lb'), 'lb', 'kg'), 37.5, 1e-9);
close('toWeightUnit 2.5 kg shown in lb', toWeightUnit(2.5, 'lb'), 2.5 * KG_TO_LB, 1e-12);
equal('toWeightUnit kg passthrough', toWeightUnit(2.5, 'kg'), 2.5);

const swLbRes = unwrap(
  'spiral wound CGI/O 150# 2" cs in lb',
  computeGasketWeight({ ...swSel, quantity: 3, unit: 'lb' })
);
close('kg -> lb unit switch piece weight', swLbRes.unitWeight, swExpectedKg * KG_TO_LB, 1e-9);
close('kg -> lb unit switch batch weight', swLbRes.batchWeight, swExpectedKg * KG_TO_LB * 3, 1e-9);
close('batchWeightLb always in lb', swLbRes.batchWeightLb, swExpectedKg * KG_TO_LB * 3, 1e-9);

/* ================================================================== */
console.log('');
console.log('=== 4. Rejection of unknown sizes and invalid input ===');

const rejections: [string, GasketSelection][] = [
  ['unknown NPS 5" on Class 150 spiral wound', { family: 'spiral-wound', style: 'CG', pressureClass: 150, nps: 5, material: 'cs', quantity: 1 }],
  ['Class 400 spiral wound (not tabulated)', { family: 'spiral-wound', style: 'CG', pressureClass: 400, nps: 2, material: 'cs', quantity: 1 }],
  ['unknown spiral wound style', { family: 'spiral-wound', style: 'XYZ', pressureClass: 150, nps: 2, material: 'cs', quantity: 1 }],
  ['unknown material', { family: 'spiral-wound', style: 'CGI', pressureClass: 150, nps: 2, material: 'unobtainium', quantity: 1 }],
  ['PTFE on a metal spiral wound gasket', { family: 'spiral-wound', style: 'CGI', pressureClass: 150, nps: 2, material: 'ptfe', quantity: 1 }],
  ['quantity 0', { family: 'ring-joint', ringNo: 'RX23', material: 'cs', quantity: 0 }],
  ['negative quantity', { family: 'ring-joint', ringNo: 'RX23', material: 'cs', quantity: -3 }],
  ['fractional quantity', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 2, material: 'ptfe', quantity: 1.5 }],
  ['NaN quantity', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 2, material: 'ptfe', quantity: Number.NaN }],
  ['quantity above the 100000 cap', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 2, material: 'ptfe', quantity: 100001 }],
  ['unknown ring number', { family: 'ring-joint', ringNo: 'RX999', material: 'cs', quantity: 1 }],
  ['unknown ring shape', { family: 'ring-joint', ringNo: 'RX23', shape: 'round', material: 'cs', quantity: 1 }],
  ['non-metallic size not covered (FF 150# 5")', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 5, material: 'ptfe', quantity: 1 }],
  ['thickness below range', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 2, material: 'ptfe', quantity: 1, thickness: 0 }],
  ['thickness above range', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 2, material: 'ptfe', quantity: 1, thickness: 20 }],
  ['unknown weight unit', { ...swSel, unit: 'stone' as never }],
  ['carbon steel on a non-metallic gasket', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 2, material: 'cs', quantity: 1 }],
];

for (const [label, selection] of rejections) {
  const res = computeGasketWeight(selection);
  ok(`rejects ${label}`, res.ok === false && res.error.length > 0, res.ok ? 'unexpectedly accepted' : res.error);
}

/* ================================================================== */
console.log('');
console.log('=== 5. Determinism ===');

const runA = JSON.stringify(computeGasketWeight(swSel));
const runB = JSON.stringify(computeGasketWeight(swSel));
ok('repeated calls return identical results', runA === runB, 'JSON output is byte-identical');

/* ================================================================== */
console.log('');
console.log('=== Reference weights for the chart sections ===');

const samples: [string, GasketSelection][] = [
  ['Spiral wound CGI/O 150# 2"  cs', { family: 'spiral-wound', style: 'CGIO', pressureClass: 150, nps: 2, material: 'cs', quantity: 1 }],
  ['Spiral wound CGI/O 300# 4"  cs', { family: 'spiral-wound', style: 'CGIO', pressureClass: 300, nps: 4, material: 'cs', quantity: 1 }],
  ['Spiral wound CGI/O 600# 6"  ss304', { family: 'spiral-wound', style: 'CGIO', pressureClass: 600, nps: 6, material: 'ss304', quantity: 1 }],
  ['Spiral wound CGI   2500# 2" ss316', { family: 'spiral-wound', style: 'CGI', pressureClass: 2500, nps: 2, material: 'ss316', quantity: 1 }],
  ['Ring joint RX23 octagonal cs', { family: 'ring-joint', ringNo: 'RX23', shape: 'octagonal', material: 'cs', quantity: 1 }],
  ['Ring joint BX156 octagonal cs', { family: 'ring-joint', ringNo: 'BX156', shape: 'octagonal', material: 'cs', quantity: 1 }],
  ['Non-metallic FF 150# 4" PTFE', { family: 'non-metallic', style: 'FF', pressureClass: 150, nps: 4, material: 'ptfe', quantity: 1 }],
  ['Non-metallic RF 300# 6" CNAF fibre', { family: 'non-metallic', style: 'RF', pressureClass: 300, nps: 6, material: 'fibre', quantity: 1 }],
];

for (const [label, selection] of samples) {
  const res = computeGasketWeight(selection);
  if (!res.ok) {
    ok(`sample ${label}`, false, res.error);
    continue;
  }
  console.log(`  ${label}: ${res.unitWeightKg.toFixed(3)} kg / ${res.unitWeightLb.toFixed(3)} lb per piece`);
}

/* ================================================================== */
console.log('');
if (failures.length > 0) {
  console.log(`${failures.length} of ${checks} checks FAILED:`);
  for (const f of failures) console.log(`  - ${f}`);
  throw new Error(`check-gasket-weights: ${failures.length} failed check(s)`);
}
console.log(`All ${checks} checks passed.`);
