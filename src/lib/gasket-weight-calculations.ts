/**
 * Gasket weight calculation engine (pure, side-effect free).
 *
 * Three gasket families are modelled geometrically — no catalogue look-up of
 * finished weights, so any tabulated size can be priced by material:
 *
 *  Spiral wound (ASME B16.20, CG / CGI / CGO / CGI-O)
 *    winding  = annulus(winding ID -> winding OD) x winding thickness
 *               x density x SPIRAL_WOUND_METAL_FRACTION
 *               (the winding is a metal strip plus graphite/PTFE filler, so
 *               only part of the geometric volume is metal)
 *    inner    = annulus(inner-ring ID -> winding ID) x 4.5 mm x density
 *    outer    = annulus(winding OD -> centering-ring OD) x 3.2 mm x density
 *
 *  Ring joint (ASME B16.20 RX / BX, octagonal or oval)
 *    volume   = PI x pitch diameter x flat width A x height H x section factor
 *               (octagonal 0.82, oval PI/4 of the A x H rectangle)
 *
 *  Non-metallic (ASME B16.21, full-face FF and raised-face RF ring)
 *    volume   = annulus(ID -> OD) x thickness (default 1/16 in = 1.6 mm)
 *               Bolt holes in full-face sheets are not deducted, matching
 *               catalogue practice.
 *
 * Weights: volume (mm³) x density (kg/m³) x 1e-9 = kg. Every entry point
 * validates the selection and rejects unknown sizes, unknown or incompatible
 * materials, bad ring shapes, out-of-range thickness and non-integer or
 * negative quantities — it never returns an invented weight.
 */

import {
  GASKET_MATERIALS,
  NON_METALLIC_DEFAULT_THICKNESS_MM,
  SPIRAL_WOUND_INNER_RING_THICKNESS_MM,
  SPIRAL_WOUND_OUTER_RING_THICKNESS_MM,
  SPIRAL_WOUND_WINDING_THICKNESS_MM,
  getNonMetallicRow,
  getRingJointRow,
  getSpiralWoundRow,
  type GasketFamily,
  type GasketMaterial,
  type NonMetallicStyle,
  type RingJointShape,
  type SpiralWoundStyle,
} from '../data/gasket-dimensions';

/* ================================================================== */
/* Public types                                                        */
/* ================================================================== */

export type WeightUnit = 'kg' | 'lb';

export interface SpiralWoundSelection {
  family: 'spiral-wound';
  /** CG | CGI (IR) | CGO (OR) | CGIO (IR + OR); common aliases accepted. */
  style: string;
  pressureClass: number | string;
  nps: number | string;
  material: string;
  quantity: number;
  unit?: WeightUnit;
}

export interface RingJointSelection {
  family: 'ring-joint';
  /** Ring number, e.g. 'RX23' or 'BX156'. */
  ringNo: string;
  /** 'octagonal' (default) or 'oval'. */
  shape?: string;
  material: string;
  quantity: number;
  unit?: WeightUnit;
}

export interface NonMetallicSelection {
  family: 'non-metallic';
  /** 'FF' (full face) or 'RF' (raised-face ring). */
  style: string;
  pressureClass: number | string;
  nps: number | string;
  /** Optional thickness override in mm (default: 1.6 mm sheet). */
  thickness?: number;
  material: string;
  quantity: number;
  unit?: WeightUnit;
}

export type GasketSelection = SpiralWoundSelection | RingJointSelection | NonMetallicSelection;

export interface GasketComponent {
  id: string;
  name: string;
  /** Geometric volume of this component (mm³ -> cm³), filler included. */
  volumeCm3: number;
  weightKg: number;
}

interface GasketBase {
  family: GasketFamily;
  label: string;
  style: string;
  pressureClass: number | null;
  nps: number | null;
  npsLabel: string | null;
  ringNo: string | null;
  material: GasketMaterial;
  quantity: number;
  unit: WeightUnit;
  dimensions: { innerDiameterMm: number; outerDiameterMm: number; thicknessMm: number };
  components: GasketComponent[];
}

export interface GasketWeightOk extends GasketBase {
  ok: true;
  /** Sum of the geometric component volumes (composite windings included). */
  volumeCm3: number;
  unitWeightKg: number;
  unitWeightLb: number;
  batchWeightKg: number;
  batchWeightLb: number;
  /** Piece weight in the requested unit. */
  unitWeight: number;
  /** Batch weight in the requested unit. */
  batchWeight: number;
}

export interface GasketWeightError {
  ok: false;
  error: string;
}

export type GasketWeightResult = GasketWeightOk | GasketWeightError;

/* ================================================================== */
/* Unit conversion                                                     */
/* ================================================================== */

/** Pounds per kilogram (same constant as src/lib/flange-calculations.ts). */
export const KG_TO_LB = 2.2046226218;
/** Kilograms per pound. */
export const LB_TO_KG = 0.45359237;

/** Share of the winding cross-section that is metal strip (balance = filler). */
export const SPIRAL_WOUND_METAL_FRACTION = 0.5;

/** Cross-section fill of a ring-joint ring relative to its A x H rectangle. */
export const RING_JOINT_SECTION_FACTORS: Record<RingJointShape, number> = {
  octagonal: 0.82,
  oval: Math.PI / 4,
};

export function toWeightUnit(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kg * KG_TO_LB : kg;
}

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return value;
  return to === 'lb' ? value * KG_TO_LB : value * LB_TO_KG;
}

/* ================================================================== */
/* Input normalisation                                                 */
/* ================================================================== */

function normalizeUnit(unit: string | undefined): WeightUnit | null {
  if (unit === undefined || unit === null) return 'kg';
  const key = String(unit).trim().toLowerCase();
  if (key === '' || key === 'kg' || key === 'kgs' || key === 'kilogram' || key === 'kilograms') return 'kg';
  if (key === 'lb' || key === 'lbs' || key === 'pound' || key === 'pounds') return 'lb';
  return null;
}

export function normalizeSpiralWoundStyle(value: string): SpiralWoundStyle | null {
  const key = String(value ?? '').trim().toUpperCase().replace(/[\s_]/g, '');
  switch (key) {
    case 'CG':
    case 'BASIC':
      return 'CG';
    case 'CGI':
    case 'IR':
    case 'INNER':
      return 'CGI';
    case 'CGO':
    case 'OR':
    case 'OUTER':
      return 'CGO';
    case 'CGIO':
    case 'CGI/O':
    case 'CGI+O':
    case 'CGOI':
    case 'IR+OR':
    case 'IROR':
    case 'BOTH':
      return 'CGIO';
    default:
      return null;
  }
}

export function normalizeNonMetallicStyle(value: string): NonMetallicStyle | null {
  const key = String(value ?? '').trim().toUpperCase().replace(/[\s_-]/g, '');
  if (key === 'FF' || key === 'FULLFACE' || key === 'FULL') return 'FF';
  if (key === 'RF' || key === 'RING' || key === 'RAISEDFACE') return 'RF';
  return null;
}

function normalizeRingShape(value: string | undefined): RingJointShape | null {
  if (value === undefined || value === null || String(value).trim() === '') return 'octagonal';
  const key = String(value).trim().toLowerCase();
  if (key === 'octagonal' || key === 'oct' || key === 'octagon') return 'octagonal';
  if (key === 'oval') return 'oval';
  return null;
}

/** Accepts 2, '2', '2"', '1-1/2', '1 1/2', '3/4', 'NPS 2'. Returns null when unparseable. */
export function normalizeNps(value: number | string): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = String(value ?? '')
    .trim()
    .replace(/^nps[\s-]*/i, '')
    .replace(/["']/g, '')
    .replace(/\s*in\.?$/i, '')
    .trim();
  if (raw === '') return null;
  const mixed = raw.match(/^(\d+)[-\s]+(\d+)\/(\d+)$/);
  if (mixed) {
    const denom = Number(mixed[3]);
    if (denom === 0) return null;
    return Number(mixed[1]) + Number(mixed[2]) / denom;
  }
  const frac = raw.match(/^(\d+)\/(\d+)$/);
  if (frac) {
    const denom = Number(frac[2]);
    if (denom === 0) return null;
    return Number(frac[1]) / denom;
  }
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export function parsePressureClass(value: number | string): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.trunc(value) : null;
  const match = String(value ?? '').match(/\d+/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

/* ================================================================== */
/* Helpers                                                             */
/* ================================================================== */

function fail(error: string): GasketWeightError {
  return { ok: false, error };
}

function validateQuantity(quantity: number): string | null {
  if (typeof quantity !== 'number' || !Number.isFinite(quantity)) {
    return 'Quantity must be a finite number.';
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return 'Quantity must be a positive whole number.';
  }
  if (quantity > 100000) {
    return 'Quantity is too large for a single calculation (max 100000).';
  }
  return null;
}

function resolveMaterial(id: string, family: GasketFamily): { material?: GasketMaterial; error?: string } {
  const key = String(id ?? '').trim().toLowerCase();
  const material = GASKET_MATERIALS.find((m) => m.id.toLowerCase() === key);
  if (!material) return { error: `Unknown gasket material "${id}".` };
  if (!material.families.includes(family)) {
    return { error: `Material "${material.id}" is not used for ${family} gaskets.` };
  }
  return { material };
}

function annulusVolumeMm3(id: number, od: number, thickness: number): number {
  return (Math.PI / 4) * (od * od - id * id) * thickness;
}

function finalize(base: GasketBase): GasketWeightOk {
  const unitWeightKg = base.components.reduce((sum, c) => sum + c.weightKg, 0);
  const volumeCm3 = base.components.reduce((sum, c) => sum + c.volumeCm3, 0);
  const batchWeightKg = unitWeightKg * base.quantity;
  return {
    ok: true,
    ...base,
    volumeCm3,
    unitWeightKg,
    unitWeightLb: toWeightUnit(unitWeightKg, 'lb'),
    batchWeightKg,
    batchWeightLb: toWeightUnit(batchWeightKg, 'lb'),
    unitWeight: toWeightUnit(unitWeightKg, base.unit),
    batchWeight: toWeightUnit(batchWeightKg, base.unit),
  };
}

export function getMaterialsForFamily(family: GasketFamily): GasketMaterial[] {
  return GASKET_MATERIALS.filter((m) => m.families.includes(family));
}

/* ================================================================== */
/* Family calculators                                                  */
/* ================================================================== */

function computeSpiralWound(selection: SpiralWoundSelection): GasketWeightResult {
  const style = normalizeSpiralWoundStyle(selection.style);
  if (!style) {
    return fail(`Unknown spiral wound style "${selection.style}" (use CG, CGI/IR, CGO/OR or CGIO/IR+OR).`);
  }
  const cls = parsePressureClass(selection.pressureClass);
  if (cls === null) return fail(`Unknown pressure class "${selection.pressureClass}".`);
  const nps = normalizeNps(selection.nps);
  if (nps === null) return fail(`Unknown nominal pipe size "${selection.nps}".`);
  const row = getSpiralWoundRow(cls, nps);
  if (!row) return fail(`No ASME B16.20 spiral wound data for Class ${cls}, NPS ${selection.nps}.`);

  const qtyError = validateQuantity(selection.quantity);
  if (qtyError) return fail(qtyError);
  const materialResult = resolveMaterial(selection.material, 'spiral-wound');
  if (!materialResult.material) return fail(materialResult.error ?? 'Invalid material.');
  const material = materialResult.material;
  const unit = normalizeUnit(selection.unit);
  if (unit === null) {
    return fail(`Unknown weight unit "${String(selection.unit)}" (use kg or lb).`);
  }

  const density = material.density;
  const components: GasketComponent[] = [];

  const windingVol = annulusVolumeMm3(row.windingId, row.windingOd, SPIRAL_WOUND_WINDING_THICKNESS_MM);
  components.push({
    id: 'winding',
    name: 'Spiral wound element (metal strip + filler)',
    volumeCm3: windingVol / 1000,
    weightKg: windingVol * density * 1e-9 * SPIRAL_WOUND_METAL_FRACTION,
  });

  const hasInner = style === 'CGI' || style === 'CGIO';
  if (hasInner) {
    const vol = annulusVolumeMm3(row.innerRingId, row.windingId, SPIRAL_WOUND_INNER_RING_THICKNESS_MM);
    components.push({
      id: 'inner-ring',
      name: 'Inner ring',
      volumeCm3: vol / 1000,
      weightKg: vol * density * 1e-9,
    });
  }

  const hasOuter = style === 'CGO' || style === 'CGIO';
  if (hasOuter) {
    const vol = annulusVolumeMm3(row.windingOd, row.outerRingOd, SPIRAL_WOUND_OUTER_RING_THICKNESS_MM);
    components.push({
      id: 'outer-ring',
      name: 'Outer (centering) ring',
      volumeCm3: vol / 1000,
      weightKg: vol * density * 1e-9,
    });
  }

  return finalize({
    family: 'spiral-wound',
    label: `Spiral wound ${style}, Class ${cls}, NPS ${row.npsLabel}`,
    style,
    pressureClass: cls,
    nps: row.nps,
    npsLabel: row.npsLabel,
    ringNo: null,
    material,
    quantity: selection.quantity,
    unit,
    dimensions: {
      innerDiameterMm: hasInner ? row.innerRingId : row.windingId,
      outerDiameterMm: hasOuter ? row.outerRingOd : row.windingOd,
      thicknessMm: SPIRAL_WOUND_WINDING_THICKNESS_MM,
    },
    components,
  });
}

function computeRingJoint(selection: RingJointSelection): GasketWeightResult {
  const row = getRingJointRow(selection.ringNo);
  if (!row) return fail(`Unknown ring joint gasket "${selection.ringNo}".`);
  const shape = normalizeRingShape(selection.shape);
  if (!shape) {
    return fail(`Unknown ring joint shape "${String(selection.shape)}" (use octagonal or oval).`);
  }

  const qtyError = validateQuantity(selection.quantity);
  if (qtyError) return fail(qtyError);
  const materialResult = resolveMaterial(selection.material, 'ring-joint');
  if (!materialResult.material) return fail(materialResult.error ?? 'Invalid material.');
  const material = materialResult.material;
  const unit = normalizeUnit(selection.unit);
  if (unit === null) {
    return fail(`Unknown weight unit "${String(selection.unit)}" (use kg or lb).`);
  }

  const sectionFactor = RING_JOINT_SECTION_FACTORS[shape];
  const volumeMm3 =
    Math.PI * row.pitchDiameter * row.ringWidth * row.ringHeight * sectionFactor;
  const weightKg = volumeMm3 * material.density * 1e-9;

  const components: GasketComponent[] = [
    {
      id: 'ring',
      name: `${shape === 'octagonal' ? 'Octagonal' : 'Oval'} ring joint section`,
      volumeCm3: volumeMm3 / 1000,
      weightKg,
    },
  ];

  return finalize({
    family: 'ring-joint',
    label: `Ring joint ${row.ringNo} (${shape})`,
    style: shape,
    pressureClass: null,
    nps: null,
    npsLabel: null,
    ringNo: row.ringNo,
    material,
    quantity: selection.quantity,
    unit,
    dimensions: {
      innerDiameterMm: row.pitchDiameter - row.ringWidth,
      outerDiameterMm: row.pitchDiameter + row.ringWidth,
      thicknessMm: row.ringHeight,
    },
    components,
  });
}

function computeNonMetallic(selection: NonMetallicSelection): GasketWeightResult {
  const style = normalizeNonMetallicStyle(selection.style);
  if (!style) {
    return fail(`Unknown non-metallic gasket style "${selection.style}" (use FF or RF).`);
  }
  const cls = parsePressureClass(selection.pressureClass);
  if (cls === null) return fail(`Unknown pressure class "${selection.pressureClass}".`);
  const nps = normalizeNps(selection.nps);
  if (nps === null) return fail(`Unknown nominal pipe size "${selection.nps}".`);
  const row = getNonMetallicRow(style, cls, nps);
  if (!row) {
    return fail(`No ASME B16.21 ${style} gasket data for Class ${cls}, NPS ${selection.nps}.`);
  }

  const qtyError = validateQuantity(selection.quantity);
  if (qtyError) return fail(qtyError);
  const materialResult = resolveMaterial(selection.material, 'non-metallic');
  if (!materialResult.material) return fail(materialResult.error ?? 'Invalid material.');
  const material = materialResult.material;
  const unit = normalizeUnit(selection.unit);
  if (unit === null) {
    return fail(`Unknown weight unit "${String(selection.unit)}" (use kg or lb).`);
  }

  const thickness =
    selection.thickness === undefined || selection.thickness === null
      ? row.thickness || NON_METALLIC_DEFAULT_THICKNESS_MM
      : selection.thickness;
  if (typeof thickness !== 'number' || !Number.isFinite(thickness)) {
    return fail('Gasket thickness must be a number in mm.');
  }
  if (thickness < 0.5 || thickness > 12.7) {
    return fail(`Gasket thickness ${thickness} mm is outside the supported 0.5-12.7 mm range.`);
  }

  const volumeMm3 = annulusVolumeMm3(row.innerDiameter, row.outerDiameter, thickness);
  const weightKg = volumeMm3 * material.density * 1e-9;
  const components: GasketComponent[] = [
    {
      id: style === 'FF' ? 'full-face' : 'ring',
      name: style === 'FF' ? 'Full-face gasket (bolt holes not deducted)' : 'Raised-face ring gasket',
      volumeCm3: volumeMm3 / 1000,
      weightKg,
    },
  ];

  return finalize({
    family: 'non-metallic',
    label: `Non-metallic ${style}, Class ${cls}, NPS ${row.npsLabel}, ${thickness} mm`,
    style,
    pressureClass: cls,
    nps: row.nps,
    npsLabel: row.npsLabel,
    ringNo: null,
    material,
    quantity: selection.quantity,
    unit,
    dimensions: {
      innerDiameterMm: row.innerDiameter,
      outerDiameterMm: row.outerDiameter,
      thicknessMm: thickness,
    },
    components,
  });
}

/* ================================================================== */
/* Public API                                                          */
/* ================================================================== */

/**
 * Compute the piece weight and batch weight of a gasket.
 *
 * @param selection family-specific selection (see GasketSelection)
 * @returns the weight breakdown in kg and lb, or `{ ok: false, error }` when
 *          the size, material, shape, thickness, quantity or unit is invalid
 */
export function computeGasketWeight(selection: GasketSelection): GasketWeightResult {
  if (!selection || typeof selection !== 'object') {
    return fail('Missing gasket selection.');
  }
  switch (selection.family) {
    case 'spiral-wound':
      return computeSpiralWound(selection);
    case 'ring-joint':
      return computeRingJoint(selection);
    case 'non-metallic':
      return computeNonMetallic(selection);
    default:
      return fail(
        `Unknown gasket family "${String((selection as { family?: unknown }).family)}".`
      );
  }
}

/** Alias, symmetric with computeFlangeWeight() in src/lib/flange-calculations.ts. */
export const calculateGasketWeight = computeGasketWeight;
