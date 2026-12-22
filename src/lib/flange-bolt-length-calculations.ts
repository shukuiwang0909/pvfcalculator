/**
 * Flange stud-bolt length calculation core.
 *
 * The calculation is intentionally explicit and deterministic:
 *   raw length = 2 x (B16.5 flange thickness + RF face height when RF)
 *              + gasket stack
 *              + 2 x heavy-hex nut height
 *              + 2 ends x 2 thread pitches protrusion
 *
 * The standard stud length is the raw length rounded up to the next 0.25 in
 * increment. Invalid class/size/type combinations return a 
 * { valid: false, reason } result instead of throwing.
 */

import {
  IN_TO_MM,
  STUD_LENGTH_ROUNDING_IN,
  STUD_LENGTH_RULES,
  computeStudLengthParts,
  getFlangeBoltBaseData,
  getQuickReferenceTable,
  isBoltFlangeType,
  roundUpStudLength,
  type BoltFlangeType,
  type FacingType,
  type QuickReferenceEntry,
} from '../data/flange-bolt-lengths';

export { IN_TO_MM, STUD_LENGTH_ROUNDING_IN, STUD_LENGTH_RULES };
export type { BoltFlangeType, FacingType, QuickReferenceEntry };

export interface FlangeBoltLengthInput {
  cls: number;
  nps: number;
  flangeType: BoltFlangeType;
  facing: FacingType;
  /** Optional gasket stack override (mm). */
  gasketThicknessMm?: number;
  /** Optional one-nut height override (mm). */
  nutHeightMm?: number;
  /** Threads of stud protrusion beyond each nut. Default 2. */
  protrusionThreads?: number;
}

export interface FlangeBoltLengthResult {
  valid: boolean;
  reason?: string;
  cls: number;
  nps: number;
  npsLabel: string;
  flangeType: BoltFlangeType;
  facing: FacingType;
  boltCount: number;
  studDiaIn: number;
  studDiaMm: number;
  studLabel: string;
  tpi: number;
  threadPitchMm: number;
  flangeThicknessMm: number;
  raisedFaceHeightMm: number;
  effectiveFlangeThicknessMm: number;
  gasketThicknessMm: number;
  nutHeightIn: number;
  nutHeightMm: number;
  nutStackMm: number;
  protrusionThreads: number;
  protrusionMm: number;
  flangeStackMm: number;
  rawLengthIn: number;
  rawLengthMm: number;
  minLengthIn: number;
  minLengthMm: number;
  roundingIncrementIn: number;
  basis: string;
}

function invalidResult(input: FlangeBoltLengthInput, reason: string): FlangeBoltLengthResult {
  const cls = Number.isFinite(input.cls) ? input.cls : 0;
  const nps = Number.isFinite(input.nps) ? input.nps : 0;
  return {
    valid: false,
    reason,
    cls,
    nps,
    npsLabel: '',
    flangeType: input.flangeType,
    facing: input.facing,
    boltCount: 0,
    studDiaIn: 0,
    studDiaMm: 0,
    studLabel: '',
    tpi: 0,
    threadPitchMm: 0,
    flangeThicknessMm: 0,
    raisedFaceHeightMm: 0,
    effectiveFlangeThicknessMm: 0,
    gasketThicknessMm: 0,
    nutHeightIn: 0,
    nutHeightMm: 0,
    nutStackMm: 0,
    protrusionThreads: 0,
    protrusionMm: 0,
    flangeStackMm: 0,
    rawLengthIn: 0,
    rawLengthMm: 0,
    minLengthIn: 0,
    minLengthMm: 0,
    roundingIncrementIn: STUD_LENGTH_ROUNDING_IN,
    basis: STUD_LENGTH_RULES.basis,
  };
}

export function calculateFlangeBoltLength(input: FlangeBoltLengthInput): FlangeBoltLengthResult {
  const cls = Number(input.cls);
  const nps = Number(input.nps);
  if (!Number.isFinite(cls) || !Number.isFinite(nps)) {
    return invalidResult(input, 'Class and NPS must be finite numbers.');
  }
  if (!isBoltFlangeType(input.flangeType)) {
    return invalidResult(input, `Unknown flange type "${String(input.flangeType)}".`);
  }
  if (input.facing !== 'RF' && input.facing !== 'RTJ') {
    return invalidResult(input, `Unknown facing type "${String(input.facing)}".`);
  }
  if (input.gasketThicknessMm !== undefined && (!Number.isFinite(input.gasketThicknessMm) || input.gasketThicknessMm < 0)) {
    return invalidResult(input, 'gasketThicknessMm must be a non-negative finite number.');
  }
  if (input.nutHeightMm !== undefined && (!Number.isFinite(input.nutHeightMm) || input.nutHeightMm <= 0)) {
    return invalidResult(input, 'nutHeightMm must be a positive finite number.');
  }
  if (input.protrusionThreads !== undefined && (!Number.isFinite(input.protrusionThreads) || input.protrusionThreads < 0)) {
    return invalidResult(input, 'protrusionThreads must be a non-negative finite number.');
  }

  const base = getFlangeBoltBaseData(cls, nps, input.flangeType);
  if (!base) {
    return invalidResult(input, `No ASME B16.5 bolting data for Class ${cls}, NPS ${nps}" (${input.flangeType}).`);
  }

  const parts = computeStudLengthParts(base, input.facing, {
    gasketThicknessMm: input.gasketThicknessMm,
    nutHeightMm: input.nutHeightMm,
    protrusionThreads: input.protrusionThreads,
  });
  if (!Number.isFinite(parts.rawLengthMm) || parts.rawLengthMm <= 0) {
    return invalidResult(input, 'Unable to compute a valid stud length from the supplied dimensions.');
  }

  const rounded = roundUpStudLength(parts.rawLengthMm);
  return {
    valid: true,
    cls,
    nps,
    npsLabel: base.npsLabel,
    flangeType: base.flangeType,
    facing: input.facing,
    boltCount: base.boltCount,
    studDiaIn: base.studSpec.dIn,
    studDiaMm: Number((base.studSpec.dIn * IN_TO_MM).toFixed(3)),
    studLabel: base.studSpec.label,
    tpi: base.studSpec.tpi,
    threadPitchMm: parts.threadPitchMm,
    flangeThicknessMm: base.flangeThicknessMm,
    raisedFaceHeightMm: base.raisedFaceHeightMm,
    effectiveFlangeThicknessMm: parts.effectiveFlangeThicknessMm,
    gasketThicknessMm: parts.gasketThicknessMm,
    nutHeightIn: Number((parts.nutHeightMm / IN_TO_MM).toFixed(4)),
    nutHeightMm: parts.nutHeightMm,
    nutStackMm: parts.nutStackMm,
    protrusionThreads: parts.protrusionThreads,
    protrusionMm: parts.protrusionMm,
    flangeStackMm: parts.flangeStackMm,
    rawLengthIn: parts.rawLengthIn,
    rawLengthMm: parts.rawLengthMm,
    minLengthIn: rounded.lengthIn,
    minLengthMm: rounded.lengthMm,
    roundingIncrementIn: STUD_LENGTH_ROUNDING_IN,
    basis: STUD_LENGTH_RULES.basis,
  };
}

export function quickReferenceTable(flangeType: BoltFlangeType = 'WN'): QuickReferenceEntry[] {
  return getQuickReferenceTable(flangeType);
}

export const QUICK_REFERENCE_WN = quickReferenceTable('WN');
