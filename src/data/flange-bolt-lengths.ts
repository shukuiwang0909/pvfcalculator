/**
 * ASME B16.5 flange stud-bolt length data and rules.
 *
 * Base flange thicknesses, bolt counts, bolt-hole diameters and raised-face
 * heights come from src/data/flange-dimensions.ts (ASME B16.5-2020). Stud
 * diameters are mapped from B16.5 bolt-hole diameters via bolt-dimensions.ts.
 *
 * Length rule (documented and exported as STUD_LENGTH_RULES):
 *   min raw length = 2 x (flange thickness + RF face height when RF)
 *                  + gasket stack
 *                  + 2 x heavy-hex nut height
 *                  + 2 ends x 2 thread pitches protrusion
 *
 * RF default gasket stack is 4.5 mm (ASME B16.20 spiral-wound nominal).
 * RTJ default effective ring-gasket stack is 12.7 mm (0.5 in), conservative
 * reference; RTJ does not add the raised-face height. Heavy-hex nut heights
 * follow ASME B18.2.2 nominal dimensions and are listed in NUT_HEIGHTS_IN.
 * Results are rounded up to the next 0.25 in standard stud-length increment.
 */

import {
  CLASS_DATA,
  CLASS_LIST,
  NPS_LIST,
  npsIndex,
  soThickness,
} from './flange-dimensions';
import { boltSpecForHole, type BoltSpec } from './bolt-dimensions';

export const IN_TO_MM = 25.4;
export const STUD_LENGTH_ROUNDING_IN = 0.25;
export const DEFAULT_PROTRUSION_THREADS = 2;

export type BoltFlangeType = 'WN' | 'SO' | 'SW' | 'THD' | 'BL';
export type FacingType = 'RF' | 'RTJ';

export const BOLT_FLANGE_TYPES: { id: BoltFlangeType; name: string; desc: string }[] = [
  { id: 'WN',  name: 'Weld Neck',   desc: 'Tapered hub, butt-weld end' },
  { id: 'SO',  name: 'Slip On',     desc: 'Straight hub, slips over pipe' },
  { id: 'SW',  name: 'Socket Weld', desc: 'Straight hub, socket fillet weld' },
  { id: 'THD', name: 'Threaded',    desc: 'Straight hub, threaded bore' },
  { id: 'BL',  name: 'Blind',       desc: 'Solid disk, bolts over open end' },
];

export const FACING_TYPES: { id: FacingType; name: string; desc: string }[] = [
  { id: 'RF',  name: 'Raised Face (RF)',      desc: 'Standard raised face, spiral-wound / sheet gasket' },
  { id: 'RTJ', name: 'Ring Type Joint (RTJ)', desc: 'Ring joint groove, ASME B16.20 metallic ring' },
];

export function isBoltFlangeType(value: string): value is BoltFlangeType {
  return value === 'WN' || value === 'SO' || value === 'SW' || value === 'THD' || value === 'BL';
}

/**
 * Effective gasket stack used by default, mm.
 *  - RF: 4.5 mm ASME B16.20 spiral-wound gasket nominal thickness.
 *  - RTJ: 12.7 mm (0.5 in) conservative effective metallic ring stack.
 */
export const GASKET_THICKNESS_MM: Record<FacingType, number> = {
  RF: 4.5,
  RTJ: 12.7,
};

export const STUD_LENGTH_RULES = {
  protrusionThreadsPerEnd: DEFAULT_PROTRUSION_THREADS,
  roundingIncrementIn: STUD_LENGTH_ROUNDING_IN,
  rfGasketThicknessMm: GASKET_THICKNESS_MM.RF,
  rtjGasketEffectiveThicknessMm: GASKET_THICKNESS_MM.RTJ,
  basis:
    'Minimum stud length = 2 x (B16.5 flange thickness + RF face height when RF) + gasket stack ' +
    '+ 2 x heavy-hex nut height + 2 ends x 2 thread pitches of protrusion; rounded up to the next 0.25 in.',
} as const;

/** ASME B18.2.2 heavy-hex nut nominal heights, in. */
export const NUT_HEIGHTS_IN: Record<number, number> = {
  0.5: 0.4375,
  0.625: 0.5625,
  0.75: 0.6875,
  0.875: 0.75,
  1: 0.875,
  1.125: 1.0,
  1.25: 1.125,
  1.375: 1.25,
  1.5: 1.375,
  1.625: 1.5,
  1.75: 1.625,
  1.875: 1.75,
  2: 1.875,
  2.25: 2.125,
  2.5: 2.375,
  2.75: 2.625,
  3: 2.875,
  3.25: 3.125,
  3.5: 3.375,
  3.75: 3.625,
  4: 3.875,
};

export function nutHeightIn(dIn: number): number {
  const exact = NUT_HEIGHTS_IN[dIn];
  if (exact) return exact;
  return dIn >= 0.875 ? dIn - 0.125 : dIn - 0.0625;
}

function parseBoltCell(cell: string | undefined): { count: number; holeDiaMm: number } | null {
  if (!cell || cell === '—') return null;
  const match = cell.match(/^(\d+)\s*[×x]\s*([\d.]+)/);
  if (!match) return null;
  const count = Number(match[1]);
  const holeDiaMm = Number(match[2]);
  if (!Number.isFinite(count) || !Number.isFinite(holeDiaMm) || count <= 0 || holeDiaMm <= 0) return null;
  return { count, holeDiaMm };
}

export interface FlangeBoltBaseData {
  cls: number;
  nps: number;
  npsLabel: string;
  flangeType: BoltFlangeType;
  boltCount: number;
  holeDiaMm: number;
  studSpec: BoltSpec;
  flangeThicknessMm: number;
  raisedFaceHeightMm: number;
  nutHeightIn: number;
  nutHeightMm: number;
  bcdMm: number;
}

export function getFlangeBoltBaseData(
  cls: number,
  nps: number,
  flangeType: BoltFlangeType
): FlangeBoltBaseData | null {
  if (!isBoltFlangeType(flangeType)) return null;
  const cd = CLASS_DATA[cls];
  const idx = npsIndex(nps);
  if (!cd || idx < 0 || !cd.validNps.includes(nps)) return null;

  const parsed = parseBoltCell(cd.bolts[idx]);
  if (!parsed) return null;

  const studSpec = boltSpecForHole(parsed.holeDiaMm);
  if (!studSpec) return null;

  let flangeThicknessMm: number;
  if (flangeType === 'BL') {
    flangeThicknessMm = cd.tBl[idx];
  } else if (flangeType === 'WN') {
    flangeThicknessMm = cd.tWn[idx];
  } else {
    flangeThicknessMm = soThickness(cls, cd.tWn[idx]);
  }
  if (!flangeThicknessMm || !Number.isFinite(flangeThicknessMm)) return null;

  const nutHIn = nutHeightIn(studSpec.dIn);
  return {
    cls,
    nps,
    npsLabel: NPS_LIST[idx].label,
    flangeType,
    boltCount: parsed.count,
    holeDiaMm: parsed.holeDiaMm,
    studSpec,
    flangeThicknessMm,
    raisedFaceHeightMm: cd.rfHeight,
    nutHeightIn: nutHIn,
    nutHeightMm: nutHIn * IN_TO_MM,
    bcdMm: cd.bcd[idx],
  };
}

export interface StudLengthOptions {
  gasketThicknessMm?: number;
  nutHeightMm?: number;
  protrusionThreads?: number;
}

export interface StudLengthParts {
  facing: FacingType;
  flangeThicknessMm: number;
  raisedFaceHeightMm: number;
  effectiveFlangeThicknessMm: number;
  flangeStackMm: number;
  gasketThicknessMm: number;
  nutHeightMm: number;
  nutStackMm: number;
  threadPitchMm: number;
  protrusionThreads: number;
  protrusionMm: number;
  rawLengthMm: number;
  rawLengthIn: number;
}

export function computeStudLengthParts(
  base: FlangeBoltBaseData,
  facing: FacingType,
  options: StudLengthOptions = {}
): StudLengthParts {
  const nutH = options.nutHeightMm ?? base.nutHeightMm;
  const gasket = options.gasketThicknessMm ?? GASKET_THICKNESS_MM[facing];
  const protrusionThreads = options.protrusionThreads ?? DEFAULT_PROTRUSION_THREADS;
  const threadPitchMm = IN_TO_MM / base.studSpec.tpi;
  const faceH = facing === 'RF' ? base.raisedFaceHeightMm : 0;
  const effectiveFlangeThicknessMm = base.flangeThicknessMm + faceH;
  const flangeStackMm = 2 * effectiveFlangeThicknessMm;
  const nutStackMm = 2 * nutH;
  const protrusionMm = 2 * protrusionThreads * threadPitchMm;
  const rawLengthMm = flangeStackMm + gasket + nutStackMm + protrusionMm;
  return {
    facing,
    flangeThicknessMm: base.flangeThicknessMm,
    raisedFaceHeightMm: faceH,
    effectiveFlangeThicknessMm,
    flangeStackMm,
    gasketThicknessMm: gasket,
    nutHeightMm: nutH,
    nutStackMm,
    threadPitchMm,
    protrusionThreads,
    protrusionMm,
    rawLengthMm,
    rawLengthIn: rawLengthMm / IN_TO_MM,
  };
}

export interface RoundedStudLength {
  lengthIn: number;
  lengthMm: number;
  rawIn: number;
  rawMm: number;
}

export function roundUpStudLength(rawMm: number): RoundedStudLength {
  const rawIn = rawMm / IN_TO_MM;
  const steps = Math.ceil((rawIn - 1e-9) / STUD_LENGTH_ROUNDING_IN);
  const roundedIn = steps * STUD_LENGTH_ROUNDING_IN;
  return {
    lengthIn: Number(roundedIn.toFixed(4)),
    lengthMm: Number((roundedIn * IN_TO_MM).toFixed(3)),
    rawIn,
    rawMm,
  };
}

export interface QuickReferenceEntry {
  cls: number;
  nps: number;
  npsLabel: string;
  flangeType: BoltFlangeType;
  boltCount: number;
  studDiaIn: number;
  studDiaLabel: string;
  flangeThicknessMm: number;
  raisedFaceHeightMm: number;
  rfLengthIn: number;
  rfLengthMm: number;
  rtjLengthIn: number;
  rtjLengthMm: number;
}

export function buildQuickReferenceTable(flangeType: BoltFlangeType = 'WN'): QuickReferenceEntry[] {
  const out: QuickReferenceEntry[] = [];
  for (const cls of CLASS_LIST) {
    for (const npsInfo of NPS_LIST) {
      const base = getFlangeBoltBaseData(cls, npsInfo.nps, flangeType);
      if (!base) continue;
      const rf = roundUpStudLength(computeStudLengthParts(base, 'RF').rawLengthMm);
      const rtj = roundUpStudLength(computeStudLengthParts(base, 'RTJ').rawLengthMm);
      out.push({
        cls,
        nps: npsInfo.nps,
        npsLabel: npsInfo.label,
        flangeType,
        boltCount: base.boltCount,
        studDiaIn: base.studSpec.dIn,
        studDiaLabel: base.studSpec.label,
        flangeThicknessMm: base.flangeThicknessMm,
        raisedFaceHeightMm: base.raisedFaceHeightMm,
        rfLengthIn: rf.lengthIn,
        rfLengthMm: rf.lengthMm,
        rtjLengthIn: rtj.lengthIn,
        rtjLengthMm: rtj.lengthMm,
      });
    }
  }
  return out;
}

export const QUICK_REFERENCE_BY_TYPE: Record<BoltFlangeType, QuickReferenceEntry[]> = {
  WN: buildQuickReferenceTable('WN'),
  SO: buildQuickReferenceTable('SO'),
  SW: buildQuickReferenceTable('SW'),
  THD: buildQuickReferenceTable('THD'),
  BL: buildQuickReferenceTable('BL'),
};

export function getQuickReferenceTable(flangeType: BoltFlangeType = 'WN'): QuickReferenceEntry[] {
  return QUICK_REFERENCE_BY_TYPE[flangeType] ?? [];
}
