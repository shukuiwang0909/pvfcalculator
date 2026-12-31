/**
 * ASME B16.5 bolt circle diameter (PCD / BCD) dataset for the bolt circle
 * calculator.
 *
 * Every value in this table is derived from the verified dimensional data in
 * ./flange-dimensions.ts (CLASS_DATA `bcd` and `bolts` fields), which are
 * tabulations of:
 *
 *   ASME B16.5-2020, flange dimension tables (metric series), Tables 8, 9,
 *   10, 12, 14, 15 and 17 (weld neck, slip-on, socket weld, blind, threaded).
 *
 * No value here is invented: `boltCircleDiameterIn` is the B16.5 bolt circle
 * diameter converted from the stored mm values at 25.4 mm/in, and
 * `boltCount` / `boltHoleDiameterIn` are parsed from the stored
 * "count × hole-dia-mm" strings (hole diameter likewise converted at
 * 25.4 mm/in). Classes/sizes with no entry in CLASS_DATA (e.g. NPS 3-1/2 in
 * Class 900/1500, NPS 14+ in Class 2500) are omitted rather than derived.
 *
 * IMPORTANT — PCD vs bore: the bolt circle diameter (PCD, BCD) is the diameter
 * of the circle on which the bolt-hole CENTRES lie. It is NOT the flange bore
 * (the through-hole for the pipe) and not the raised-face diameter. Do not
 * substitute bore or RF dimensions for PCD.
 */

import { CLASS_DATA, npsIndex } from './flange-dimensions';

export interface BoltCircleRecord {
  /** nominal pipe size (in) */
  nps: number;
  /** ASME B16.5 pressure class (150, 300, 600, 900, 1500, 2500) */
  cls: number;
  /** bolt circle diameter / PCD (in), from B16.5 metric table ÷ 25.4 */
  boltCircleDiameterIn: number;
  /** number of bolt holes evenly spaced on the PCD */
  boltCount: number;
  /** bolt hole diameter (in), from B16.5 metric table ÷ 25.4 */
  boltHoleDiameterIn: number;
  /** primary source citation */
  source: string;
}

const SOURCE =
  'ASME B16.5-2020 flange dimension tables (metric series), Tables 8/9/10/12/14/15/17';

const MM_PER_IN = 25.4;

/** Round to 4 decimal places to avoid binary float noise on exact mm/in conversions. */
function toIn(mm: number): number {
  return Math.round((mm / MM_PER_IN) * 1e4) / 1e4;
}

/** Parse a CLASS_DATA bolts string like "8 × 22.2" (count × hole dia mm). */
function parseBolts(
  bolts: string | undefined
): { count: number; holeDiaIn: number } | null {
  if (!bolts) return null;
  const m = bolts.match(/^(\d+)\s*[×x]\s*(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const count = Number(m[1]);
  const holeMm = Number(m[2]);
  if (!Number.isFinite(count) || count <= 0) return null;
  if (!Number.isFinite(holeMm) || holeMm <= 0) return null;
  return { count, holeDiaIn: toIn(holeMm) };
}

function buildTable(): BoltCircleRecord[] {
  const records: BoltCircleRecord[] = [];
  for (const cls of Object.keys(CLASS_DATA).map(Number)) {
    const cd = CLASS_DATA[cls];
    if (!cd) continue;
    for (let idx = 0; idx < cd.bcd.length; idx++) {
      const bcdMm = cd.bcd[idx];
      // 0 marks sizes not covered by this class (e.g. NPS 3-1/2 in 900/1500)
      if (!bcdMm || bcdMm <= 0) continue;
      const nps = cd.validNps[idx];
      if (nps === undefined || npsIndex(nps) !== idx) continue;
      const parsed = parseBolts(cd.bolts[idx]);
      if (!parsed) continue;
      records.push({
        nps,
        cls,
        boltCircleDiameterIn: toIn(bcdMm),
        boltCount: parsed.count,
        boltHoleDiameterIn: parsed.holeDiaIn,
        source: SOURCE,
      });
    }
  }
  return records;
}

/**
 * Typed table keyed implicitly by NPS + class. Lookup must go through
 * getBoltCircle(nps, cls) — unknown combinations are absent, never derived.
 */
export const BOLT_CIRCLE_DATA: BoltCircleRecord[] = buildTable();

/** "nps-class" lookup index, e.g. key(4, 150) -> "4-150". */
const INDEX = new Map<string, BoltCircleRecord>(
  BOLT_CIRCLE_DATA.map((r) => [`${r.nps}-${r.cls}`, r])
);

/**
 * Return the ASME B16.5 bolt circle record for an NPS + class combination,
 * or null when the combination is not tabulated (unknown NPS, unsupported
 * class, or a size/class the standard does not cover). Never returns a
 * derived or interpolated value.
 */
export function getBoltCircle(nps: number, cls: number): BoltCircleRecord | null {
  return INDEX.get(`${nps}-${cls}`) ?? null;
}
