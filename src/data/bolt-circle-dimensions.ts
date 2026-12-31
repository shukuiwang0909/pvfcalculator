/**
 * ASME B16.5 bolt circle dimensional data (PCD) per NPS and pressure class.
 *
 * Primary source: ASME B16.5-2020, Pipe Flanges and Flanged Fittings.
 * Exact table used for each pressure class:
 *   Class 150  - Table 8
 *   Class 300  - Table 9
 *   Class 600  - Table 10
 *   Class 900  - Table 12
 *   Class 1500 - Table 14
 *   Class 2500 - Table 17
 *
 * PCD vs bore:
 *   The bolt circle diameter (BCD / PCD) is the diameter of the circle through
 *   the CENTRES of the bolt holes. It is NOT the flange bore or pipe inside
 *   diameter. Bore and flow calculations must use the pipe bore from
 *   src/data/flange-dimensions.ts (NPS_LIST.stdBore), never this value.
 *
 * Provenance and decoding:
 *   Every record is generated from the verified ASME B16.5 metric columns in
 *   src/data/flange-dimensions.ts:
 *     - CLASS_DATA[*].bcd    -> bolt circle diameter in mm
 *     - CLASS_DATA[*].bolts  -> count and hole diameter in mm (e.g. 8×19.1)
 *   No value is typed in by hand or interpolated. Inch values are the B16.5
 *   inch-table equivalents recovered from the metric tables by rounding to the
 *   nearest 1/16 in (the published inch-table resolution). Example:
 *     NPS 4, Class 150 -> BCD 190.5 mm = 7.500 in;
 *     bolts 8×19.1 mm -> 8 holes, hole diameter 0.750 in.
 *   Sizes absent from a class (NPS 3-1/2 in Classes 900/1500; NPS 14 and
 *   larger in Class 2500) are omitted. Unknown NPS/class combinations return
 *   null from getBoltCircle() and never produce a derived value.
 */

import { CLASS_DATA, CLASS_LIST, npsIndex } from './flange-dimensions';

/** One legacy/compact bolt-circle entry. */
export interface BoltCircleEntry {
  /** Nominal pipe size (NPS), in inches */
  nps: number;
  /** Bolt circle diameter (PCD) in inches - alias for boltCircleDiameterIn */
  bcdIn: number;
  /** Number of bolt holes */
  boltCount: number;
}

/** Full ASME B16.5 bolt-circle record keyed by NPS and pressure class. */
export interface BoltCircleRecord extends BoltCircleEntry {
  /** ASME B16.5 pressure class rating */
  class: number;
  /** Bolt circle diameter (PCD) in inches - NOT the flange bore */
  boltCircleDiameterIn: number;
  /** Bolt hole diameter in inches */
  boltHoleDiameterIn: number;
  /** Exact ASME B16.5-2020 table the record was decoded from */
  source: string;
}

export interface ClassBoltCircleData {
  /** Pressure class rating, e.g. 150 */
  cls: number;
  /** ASME B16.5-2020 table that is the primary source */
  sourceTable: string;
  /** Entries in ascending NPS order; sizes the standard does not define are omitted */
  entries: BoltCircleRecord[];
}

const MM_PER_IN = 25.4;

/**
 * Decode a metric ASME B16.5 dimension back to the inch-table value.
 * B16.5 inch dimensions are published in 1/16 in increments, so rounding to
 * the nearest 1/16 in recovers the tabulated inch value from its metric
 * counterpart.
 */
function mmToB16Inch(mm: number): number {
  return Math.round((mm / MM_PER_IN) * 16) / 16;
}

interface ParsedBolts {
  boltCount: number;
  holeDiameterMm: number;
}

/** Parse a CLASS_DATA bolts string such as 8×19.1 (count×hole diameter mm). */
function parseBolts(value: string): ParsedBolts | null {
  const parts = value.split('×');
  if (parts.length !== 2) return null;
  const boltCount = Number(parts[0].trim());
  const holeDiameterMm = Number(parts[1].trim());
  if (
    !Number.isInteger(boltCount) ||
    boltCount <= 0 ||
    !Number.isFinite(holeDiameterMm) ||
    holeDiameterMm <= 0
  ) {
    return null;
  }
  return { boltCount, holeDiameterMm };
}

const SOURCE_BY_CLASS: Record<number, string> = {
  150: 'ASME B16.5-2020 Table 8 (Class 150), bolt circle diameter and bolt hole columns',
  300: 'ASME B16.5-2020 Table 9 (Class 300), bolt circle diameter and bolt hole columns',
  600: 'ASME B16.5-2020 Table 10 (Class 600), bolt circle diameter and bolt hole columns',
  900: 'ASME B16.5-2020 Table 12 (Class 900), bolt circle diameter and bolt hole columns',
  1500: 'ASME B16.5-2020 Table 14 (Class 1500), bolt circle diameter and bolt hole columns',
  2500: 'ASME B16.5-2020 Table 17 (Class 2500), bolt circle diameter and bolt hole columns',
};

const records: BoltCircleRecord[] = [];
const grouped: ClassBoltCircleData[] = [];

for (const cls of CLASS_LIST) {
  const cd = CLASS_DATA[cls];
  const source = SOURCE_BY_CLASS[cls];
  if (!cd || !source) continue;

  const entries: BoltCircleRecord[] = [];
  for (const nps of cd.validNps) {
    const idx = npsIndex(nps);
    if (idx < 0) continue;

    const bcdMm = cd.bcd[idx];
    const bolts = parseBolts(cd.bolts[idx] ?? '');
    if (!bcdMm || !bolts) continue;

    const bcdIn = mmToB16Inch(bcdMm);
    const record: BoltCircleRecord = {
      nps,
      class: cls,
      boltCircleDiameterIn: bcdIn,
      bcdIn,
      boltCount: bolts.boltCount,
      boltHoleDiameterIn: mmToB16Inch(bolts.holeDiameterMm),
      source,
    };
    entries.push(record);
    records.push(record);
  }

  if (entries.length > 0) {
    grouped.push({ cls, sourceTable: source, entries });
  }
}

/** Flat table of every verified NPS × class bolt-circle record. */
export const BOLT_CIRCLE_RECORDS: BoltCircleRecord[] = records;

/** Class-grouped view retained for callers that select a pressure class first. */
export const BOLT_CIRCLE_DATA: ClassBoltCircleData[] = grouped;

/** Pressure classes for which bolt circle data exists, ascending. */
export const BOLT_CIRCLE_CLASSES: number[] = BOLT_CIRCLE_DATA.map((d) => d.cls);

/**
 * Look up one ASME B16.5 bolt-circle record by NPS (in) and pressure class.
 * Returns null when the NPS/class combination is not present in the verified
 * table; no interpolation or derived value is returned.
 */
export function getBoltCircle(nps: number, cls: number): BoltCircleRecord | null {
  return BOLT_CIRCLE_RECORDS.find((r) => r.nps === nps && r.class === cls) ?? null;
}
