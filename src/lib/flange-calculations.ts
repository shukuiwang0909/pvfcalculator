/**
 * ASME B16.5 flange weight calculation engine.
 *
 * Geometric model (true 3-D solids, NOT a flat-plate approximation):
 *
 *   Weld Neck (WN):
 *     V = disc(OD, bore, t)                     — flange ring
 *       + frustum(X → OD, L = Y − t)            — tapered hub
 *       − cylinder(bore, L)                     — bore through hub
 *       + raised face annulus (rfDia, h)
 *
 *   Slip On / Socket Weld / Threaded / Lap Joint (SO / SW / THD / LJ):
 *     V = disc(OD, bore, t)                     — flange ring
 *       + cylinder(X, L = max(0, Y − t))        — straight hub
 *       − cylinder(bore, L)
 *       + raised face annulus
 *
 *   Lap Joint (LJ) uses the same B16.5 Table 9 hub geometry as SO/SW/THD but
 *   with the loose-flange bore equal to the pipe outside diameter (ASME
 *   B16.5), which is larger than the threaded slip-on bore.
 *
 *   Blind (BL):
 *     V = disc(OD, tBl) + raised face disc (rfDia, h)
 *
 * All dimensions in mm → volume in mm³ → weight = V × ρ × 1e−9 kg (ρ in kg/m³).
 * Bolt holes are not deducted, matching standard manufacturer catalog weights.
 */

import {
  CLASS_DATA,
  MATERIALS,
  NPS_LIST,
  soThickness,
  npsIndex,
} from '../data/flange-dimensions';

export type FlangeType = 'WN' | 'SO' | 'BL' | 'SW' | 'THD' | 'LJ';

export const FLANGE_TYPES: { id: FlangeType; name: string; desc: string }[] = [
  { id: 'WN',  name: 'Weld Neck',     desc: 'Tapered hub, butt-weld end' },
  { id: 'SO',  name: 'Slip On',       desc: 'Straight hub, slips over pipe' },
  { id: 'BL',  name: 'Blind',         desc: 'Solid disk, bolts over open end' },
  { id: 'SW',  name: 'Socket Weld',   desc: 'Straight hub, socket fillet weld' },
  { id: 'THD', name: 'Threaded',      desc: 'Straight hub, threaded bore' },
  { id: 'LJ',  name: 'Lap Joint',     desc: 'Loose flange, bore equals pipe OD (use with stub end)' },
];

const PI = Math.PI;

/** Volume of a solid disc / annulus, mm³ */
function discVolume(od: number, id: number, t: number): number {
  return (PI / 4) * (od * od - id * id) * t;
}

/** Volume of a conical frustum between radii r1/r2 over length L, mm³ */
function frustumVolume(d1: number, d2: number, l: number): number {
  const r1 = d1 / 2;
  const r2 = d2 / 2;
  return (PI * l / 3) * (r1 * r1 + r1 * r2 + r2 * r2);
}

export interface VolumeBreakdown {
  ringMm3: number;   // flange ring disc
  hubMm3: number;    // hub (frustum for WN, cylinder for others) minus bore
  faceMm3: number;   // raised face
  totalMm3: number;
}

export type FlangeErrorCode =
  | 'unsupported_size_class'
  | 'invalid_flange_type'
  | 'unknown_material'
  | 'invalid_density'
  | 'missing_dimension'
  | 'non_numeric_dimension'
  | 'non_finite_dimension'
  | 'invalid_dimension'
  | 'invalid_geometry'
  | 'non_finite_result';

export interface FlangeResult {
  valid: boolean;
  type: FlangeType;
  cls: number;
  nps: number;
  npsLabel: string;
  density: number;
  dims: {
    od: number; bore: number; t: number; x: number; y: number;
    rfDia: number; rfHeight: number; bcd: number; bolts: string;
  };
  volumes: VolumeBreakdown;
  volumeCm3: number;
  weightKg: number;
  weightLb: number;
  /** Human-readable validation error; absent for a valid result. */
  error?: string;
  errorCode?: FlangeErrorCode;
  invalidFields?: string[];
}

/** A material id from MATERIALS, or an explicit density in kg/m³. */
export type MaterialSelection = string | number;

/** Numeric strings are accepted so values can be passed directly from form inputs. */
export type DimensionInput = number | string | null | undefined;

/**
 * User-supplied dimensions in mm. OD and t are always required. Non-blind types
 * also require bore, hub diameter X and length through hub Y. Raised-face
 * dimensions are optional as a pair; omitting both means no raised face.
 */
export interface CustomFlangeDimensions {
  od: DimensionInput;
  t: DimensionInput;
  bore?: DimensionInput;
  x?: DimensionInput;
  y?: DimensionInput;
  rfDia?: DimensionInput;
  rfHeight?: DimensionInput;
}

function emptyResult(type: FlangeType, cls: number, nps: number, density: number): FlangeResult {
  return {
    valid: false, type, cls, nps, npsLabel: '', density,
    dims: { od: 0, bore: 0, t: 0, x: 0, y: 0, rfDia: 0, rfHeight: 0, bcd: 0, bolts: '—' },
    volumes: { ringMm3: 0, hubMm3: 0, faceMm3: 0, totalMm3: 0 },
    volumeCm3: 0, weightKg: 0, weightLb: 0,
  };
}

function invalidResult(
  result: FlangeResult,
  errorCode: FlangeErrorCode,
  error: string,
  invalidFields: string[] = []
): FlangeResult {
  return { ...result, valid: false, errorCode, error, invalidFields };
}

/**
 * Resolve a material selection without ever returning a non-finite density.
 * Unknown material ids and non-positive explicit densities are distinguished so
 * callers can present an actionable error.
 */
function resolveDensity(selection: MaterialSelection): {
  density: number | null;
  errorCode?: 'unknown_material' | 'invalid_density';
  error?: string;
} {
  if (typeof selection === 'string') {
    const material = MATERIALS.find((m) => m.id === selection);
    if (!material) {
      return { density: null, errorCode: 'unknown_material', error: `Unknown material: ${selection}` };
    }
    return { density: material.density };
  }
  if (typeof selection !== 'number' || !Number.isFinite(selection) || selection <= 0) {
    return {
      density: null,
      errorCode: 'invalid_density',
      error: 'Density must be a finite number greater than 0 kg/m³.',
    };
  }
  return { density: selection };
}

/** Return the selected material density, or null for an invalid selection. */
export function getMaterialDensity(selection: MaterialSelection): number | null {
  return resolveDensity(selection).density;
}

/**
 * Standard ASME B16.5 path. The original numeric-density calls are unchanged;
 * a MATERIALS id can also be supplied as the fourth argument. Passing custom
 * dimensions as the fifth argument explicitly selects the custom-size path.
 */
export function computeFlangeWeight(
  type: FlangeType,
  cls: number,
  nps: number,
  density: MaterialSelection,
  customDimensions?: CustomFlangeDimensions
): FlangeResult {
  if (customDimensions !== undefined) {
    return computeCustomFlangeWeight(type, customDimensions, density);
  }

  const resolved = resolveDensity(density);
  const empty = emptyResult(type, cls, nps, resolved.density ?? 0);
  if (resolved.density === null) {
    return invalidResult(empty, resolved.errorCode!, resolved.error!, ['density']);
  }
  if (!FLANGE_TYPES.some((item) => item.id === type)) {
    return invalidResult(empty, 'invalid_flange_type', `Unsupported flange type: ${String(type)}`, ['type']);
  }

  const cd = CLASS_DATA[cls];
  const idx = npsIndex(nps);
  if (!cd || idx < 0 || !cd.validNps.includes(nps)) {
    return invalidResult(
      empty,
      'unsupported_size_class',
      `NPS ${String(nps)} is not available for Class ${String(cls)}.`,
      ['cls', 'nps']
    );
  }

  const od = cd.od[idx];
  if (!od) {
    return invalidResult(
      empty,
      'unsupported_size_class',
      `Dimensions are not available for NPS ${String(nps)} Class ${String(cls)}.`,
      ['cls', 'nps']
    );
  }

  const npsInfo = NPS_LIST[idx];
  const rfDia = cd.rfDia[idx];
  const rfH = cd.rfHeight;
  const bcd = cd.bcd[idx];
  const bolts = cd.bolts[idx] ?? '—';

  let bore: number;
  let t: number;
  let x: number;
  let y: number;
  let ringMm3 = 0;
  let hubMm3 = 0;
  let faceMm3 = 0;

  if (type === 'BL') {
    t = cd.tBl[idx];
    bore = 0;
    x = 0;
    y = 0;
    ringMm3 = discVolume(od, 0, t);
    faceMm3 = discVolume(rfDia, 0, rfH);
  } else {
    // LJ loose flanges per ASME B16.5 use the pipe OD as bore; all other
    // hubbed types use the standard-wall pipe bore from NPS_LIST.
    bore = type === 'LJ' ? npsInfo.pipeOd : npsInfo.stdBore;
    t = soThickness(cls, cd.tWn[idx]);
    x = cd.x[idx];
    y = cd.y[idx];
    ringMm3 = discVolume(od, bore, t);
    const hubLen = Math.max(0, y - t);
    if (type === 'WN') {
      hubMm3 = frustumVolume(od, x, hubLen) - discVolume(bore, 0, hubLen);
    } else {
      // SO / SW / THD — straight cylindrical hub
      hubMm3 = discVolume(x, bore, hubLen);
    }
    faceMm3 = discVolume(rfDia, bore, rfH);
  }

  const totalMm3 = ringMm3 + hubMm3 + faceMm3;
  const weightKg = totalMm3 * resolved.density * 1e-9;

  return {
    valid: true,
    type, cls, nps,
    npsLabel: npsInfo.label,
    density: resolved.density,
    dims: { od, bore, t, x, y, rfDia, rfHeight: rfH, bcd, bolts },
    volumes: { ringMm3, hubMm3, faceMm3, totalMm3 },
    volumeCm3: totalMm3 / 1000,
    weightKg,
    weightLb: weightKg * 2.2046226218,
  };
}

interface DimensionIssue {
  code: 'missing_dimension' | 'non_numeric_dimension' | 'non_finite_dimension';
  field: string;
  message: string;
}

function isMissingDimension(value: DimensionInput): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function readDimension(
  value: DimensionInput,
  field: string,
  issues: DimensionIssue[]
): number {
  if (isMissingDimension(value)) {
    issues.push({ code: 'missing_dimension', field, message: `${field} is required.` });
    return 0;
  }
  if (typeof value !== 'number' && typeof value !== 'string') {
    issues.push({ code: 'non_numeric_dimension', field, message: `${field} must be a number.` });
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(parsed)) {
    issues.push({ code: 'non_numeric_dimension', field, message: `${field} must be a number.` });
    return 0;
  }
  if (!Number.isFinite(parsed)) {
    issues.push({ code: 'non_finite_dimension', field, message: `${field} must be finite.` });
    return 0;
  }
  return parsed;
}

/**
 * Calculate a flange from user-supplied dimensions. Both argument orders
 * (type, dimensions, material) and (type, material, dimensions) are supported
 * to keep the API convenient for form and programmatic callers.
 *
 * Invalid input always returns valid:false, weight/volume zero, an error code,
 * a readable message and the affected field names; it never returns NaN or
 * Infinity as a weight.
 */
export function computeCustomFlangeWeight(
  type: FlangeType,
  dimensions: CustomFlangeDimensions,
  density: MaterialSelection
): FlangeResult;
export function computeCustomFlangeWeight(
  type: FlangeType,
  density: MaterialSelection,
  dimensions: CustomFlangeDimensions
): FlangeResult;
export function computeCustomFlangeWeight(
  type: FlangeType,
  dimensionsOrDensity: CustomFlangeDimensions | MaterialSelection,
  densityOrDimensions: MaterialSelection | CustomFlangeDimensions
): FlangeResult {
  const dimensionsFirst = typeof dimensionsOrDensity !== 'number' && typeof dimensionsOrDensity !== 'string';
  const dimensions = (dimensionsFirst ? dimensionsOrDensity : densityOrDimensions) as CustomFlangeDimensions;
  const selection = (dimensionsFirst ? densityOrDimensions : dimensionsOrDensity) as MaterialSelection;
  const resolved = resolveDensity(selection);
  const empty = emptyResult(type, 0, 0, resolved.density ?? 0);
  empty.npsLabel = 'Custom';

  if (!FLANGE_TYPES.some((item) => item.id === type)) {
    return invalidResult(empty, 'invalid_flange_type', `Unsupported flange type: ${String(type)}`, ['type']);
  }
  if (resolved.density === null) {
    return invalidResult(empty, resolved.errorCode!, resolved.error!, ['density']);
  }
  if (!dimensions || typeof dimensions !== 'object') {
    return invalidResult(empty, 'missing_dimension', 'Custom dimensions are required.', ['dimensions']);
  }

  const issues: DimensionIssue[] = [];
  const od = readDimension(dimensions.od, 'od', issues);
  const t = readDimension(dimensions.t, 't', issues);
  const isBlind = type === 'BL';
  const bore = isBlind
    ? (isMissingDimension(dimensions.bore) ? 0 : readDimension(dimensions.bore, 'bore', issues))
    : readDimension(dimensions.bore, 'bore', issues);
  const x = isBlind ? 0 : readDimension(dimensions.x, 'x', issues);
  const y = isBlind ? 0 : readDimension(dimensions.y, 'y', issues);

  const rfDiaMissing = isMissingDimension(dimensions.rfDia);
  const rfHeightMissing = isMissingDimension(dimensions.rfHeight);
  let rfDia = 0;
  let rfHeight = 0;
  if (rfDiaMissing !== rfHeightMissing) {
    const field = rfDiaMissing ? 'rfDia' : 'rfHeight';
    issues.push({
      code: 'missing_dimension',
      field,
      message: 'rfDia and rfHeight must be supplied together, or both omitted.',
    });
  } else if (!rfDiaMissing) {
    rfDia = readDimension(dimensions.rfDia, 'rfDia', issues);
    rfHeight = readDimension(dimensions.rfHeight, 'rfHeight', issues);
  }

  if (issues.length > 0) {
    return invalidResult(
      empty,
      issues[0].code,
      issues.map((issue) => issue.message).join(' '),
      [...new Set(issues.map((issue) => issue.field))]
    );
  }

  const geometryErrors: string[] = [];
  const invalidFields = new Set<string>();
  const geometryError = (field: string, message: string) => {
    invalidFields.add(field);
    geometryErrors.push(message);
  };

  if (od <= 0) geometryError('od', 'od must be greater than 0 mm.');
  if (t <= 0) geometryError('t', 't must be greater than 0 mm.');
  if (isBlind) {
    if (bore !== 0) geometryError('bore', 'A blind flange must have a zero or omitted bore.');
  } else {
    if (bore <= 0) geometryError('bore', 'bore must be greater than 0 mm for this flange type.');
    if (x <= 0) geometryError('x', 'x must be greater than 0 mm.');
    if (y <= 0) geometryError('y', 'y must be greater than 0 mm.');
    if (od > 0 && bore >= od) geometryError('bore', 'bore must be smaller than od.');
    if (bore > 0 && x <= bore) geometryError('x', 'Hub diameter x must be greater than bore.');
    if (od > 0 && x > od) geometryError('x', 'Hub diameter x cannot exceed od.');
    if (t > 0 && y < t) geometryError('y', 'Length through hub y cannot be less than thickness t.');
  }

  const hasRaisedFace = rfDia !== 0 || rfHeight !== 0;
  if (rfDia < 0) geometryError('rfDia', 'rfDia cannot be negative.');
  if (rfHeight < 0) geometryError('rfHeight', 'rfHeight cannot be negative.');
  if (hasRaisedFace) {
    if (rfDia <= 0 || rfHeight <= 0) {
      geometryError('rfDia', 'A raised face requires positive rfDia and rfHeight; use zero for both to omit it.');
      invalidFields.add('rfHeight');
    } else {
      if (rfDia <= bore) geometryError('rfDia', 'rfDia must be greater than bore.');
      if (od > 0 && rfDia > od) geometryError('rfDia', 'rfDia cannot exceed od.');
    }
  }

  if (geometryErrors.length > 0) {
    return invalidResult(empty, 'invalid_geometry', geometryErrors.join(' '), [...invalidFields]);
  }

  let ringMm3: number;
  let hubMm3 = 0;
  let faceMm3: number;
  if (isBlind) {
    ringMm3 = discVolume(od, 0, t);
    faceMm3 = discVolume(rfDia, 0, rfHeight);
  } else {
    ringMm3 = discVolume(od, bore, t);
    const hubLength = y - t;
    hubMm3 = type === 'WN'
      ? frustumVolume(od, x, hubLength) - discVolume(bore, 0, hubLength)
      : discVolume(x, bore, hubLength);
    faceMm3 = discVolume(rfDia, bore, rfHeight);
  }

  const totalMm3 = ringMm3 + hubMm3 + faceMm3;
  const weightKg = totalMm3 * resolved.density * 1e-9;
  if (!Number.isFinite(totalMm3) || !Number.isFinite(weightKg) || totalMm3 <= 0 || weightKg <= 0) {
    return invalidResult(
      empty,
      'non_finite_result',
      'The supplied dimensions do not produce a finite, positive flange volume and weight.',
      ['dimensions']
    );
  }

  return {
    valid: true,
    type,
    cls: 0,
    nps: 0,
    npsLabel: 'Custom',
    density: resolved.density,
    dims: { od, bore, t, x, y, rfDia, rfHeight, bcd: 0, bolts: '—' },
    volumes: { ringMm3, hubMm3, faceMm3, totalMm3 },
    volumeCm3: totalMm3 / 1000,
    weightKg,
    weightLb: weightKg * KG_TO_LB,
  };
}

/** Flat-plate approximation for comparison (what inaccurate calculators do) */
export function plateApproximationKg(
  type: FlangeType,
  cls: number,
  nps: number,
  density: number
): number {
  const cd = CLASS_DATA[cls];
  const idx = npsIndex(nps);
  if (!cd || idx < 0 || !cd.validNps.includes(nps) || !cd.od[idx]) return 0;
  const od = cd.od[idx];
  const bore = NPS_LIST[idx].stdBore;
  const t = type === 'BL' ? cd.tBl[idx] : soThickness(cls, cd.tWn[idx]);
  return discVolume(od, type === 'BL' ? 0 : bore, t) * density * 1e-9;
}

export const KG_TO_LB = 2.2046226218;
