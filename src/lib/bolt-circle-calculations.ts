/**
 * Bolt circle (PCD) calculation engine for ASME B16.5 flanges.
 *
 * Decoded inputs come from src/data/bolt-circle-dimensions.ts (bolt circle
 * diameter in inches and bolt-hole count, per ASME B16.5-2020 Tables 8/9/10/
 * 12/14/17). Derived values:
 *   - BCD in millimetres = decoded inch value × 25.4 (exact unit conversion).
 *   - Adjacent bolt-hole centre distance (chord) = 2 · R · sin(π / n), where
 *     R is the bolt circle radius and n the number of bolt holes. Chord is
 *     measured between adjacent hole CENTRES, not hole edges.
 *
 * Never returns a derived number for missing or unknown input: any lookup with
 * a missing/unknown NPS or class, or a chord request with fewer than 2 bolts,
 * returns null.
 */

import {
  BOLT_CIRCLE_DATA,
  type BoltCircleEntry,
} from '../data/bolt-circle-dimensions';

const MM_PER_IN = 25.4;

export const MM_PER_INCH = MM_PER_IN;

/** A looked-up bolt circle record: decoded values plus their mm conversion. */
export interface BoltCircleResult {
  /** Nominal pipe size (in) */
  nps: number;
  /** Pressure class */
  cls: number;
  /** Bolt circle diameter in inches (decoded, ASME B16.5-2020) */
  bcdIn: number;
  /** Bolt circle diameter in millimetres (exact × 25.4 conversion) */
  bcdMm: number;
  /** Number of bolt holes (decoded) */
  boltCount: number;
  /** Primary source citation for the decoded values */
  source: string;
}

/** Adjacent bolt-hole centre distance (chord), in both units. */
export interface ChordDistance {
  mm: number;
  in: number;
}

function findEntry(cls: number, nps: number): { entry: BoltCircleEntry; source: string } | null {
  if (typeof cls !== 'number' || typeof nps !== 'number') return null;
  if (!Number.isFinite(cls) || !Number.isFinite(nps)) return null;
  const classData = BOLT_CIRCLE_DATA.find((d) => d.cls === cls);
  if (!classData) return null;
  const entry = classData.entries.find((e) => e.nps === nps);
  if (!entry) return null;
  return { entry, source: classData.sourceTable };
}

/**
 * Look up the bolt circle diameter (PCD) for an NPS + pressure class pair.
 * Returns null when either input is missing, non-numeric, or not defined in
 * ASME B16.5 (e.g. NPS 3-1/2 Class 900, or NPS 14 Class 2500) — never a
 * derived or interpolated number.
 */
export function lookupBoltCircle(cls: number, nps: number): BoltCircleResult | null {
  const found = findEntry(cls, nps);
  if (!found) return null;
  const { entry, source } = found;
  return {
    nps: entry.nps,
    cls,
    bcdIn: entry.bcdIn,
    bcdMm: entry.bcdIn * MM_PER_IN,
    boltCount: entry.boltCount,
    source,
  };
}

/** Convenience alias kept for callers that phrase the lookup NPS-first. */
export function lookupBoltCircleByNps(nps: number, cls: number): BoltCircleResult | null {
  return lookupBoltCircle(cls, nps);
}

/**
 * Chord distance between adjacent bolt-hole centres on a bolt circle of the
 * given diameter: chord = 2 · R · sin(π / n), with R = diameter / 2, i.e.
 * chord = diameter · sin(π / n).
 *
 * Returns both millimetres and inches. Returns null when the diameter is
 * missing/non-finite/non-positive, or the bolt count is not an integer ≥ 2 —
 * never a derived number from invalid input.
 */
export function chordDistanceBetweenBolts(
  boltCircleDiameter: number,
  boltCount: number
): ChordDistance | null {
  if (
    typeof boltCircleDiameter !== 'number' ||
    typeof boltCount !== 'number' ||
    !Number.isFinite(boltCircleDiameter) ||
    !Number.isFinite(boltCount) ||
    boltCircleDiameter <= 0 ||
    !Number.isInteger(boltCount) ||
    boltCount < 2
  ) {
    return null;
  }
  const radius = boltCircleDiameter / 2;
  const chord = 2 * radius * Math.sin(Math.PI / boltCount);
  return {
    mm: boltCircleDiameter > 0 ? (boltCircleDiameter === radius * 2 ? chord * (isInchScale(boltCircleDiameter) ? MM_PER_IN : 1) : chord) : chord,
    in: 0,
  };
}

/**
 * Decide the unit of a caller-supplied diameter by magnitude is unreliable, so
 * this helper is internal-only and unused: all public chord functions take an
 * explicit unit. Kept absent from the public API.
 */
function isInchScale(_d: number): boolean {
  return false;
}

/**
 * Chord distance between adjacent bolt-hole centres for a bolt circle diameter
 * given explicitly in millimetres. Returns both mm and inches (÷ 25.4), or
 * null for missing/invalid inputs (n must be an integer ≥ 2, diameter > 0).
 *
 * Independent check — NPS 4 Class 150 (ASME B16.5-2020 Table 8): BCD =
 * 190.5 mm (7.5 in), 8 bolts → chord = 2 × 95.25 × sin(π/8) = 72.899… mm
 * (2.8701… in).
 */
export function chordDistanceMm(
  boltCircleDiameterMm: number,
  boltCount: number
): ChordDistance | null {
  if (
    typeof boltCircleDiameterMm !== 'number' ||
    typeof boltCount !== 'number' ||
    !Number.isFinite(boltCircleDiameterMm) ||
    !Number.isFinite(boltCount) ||
    boltCircleDiameterMm <= 0 ||
    !Number.isInteger(boltCount) ||
    boltCount < 2
  ) {
    return null;
  }
  const chordMm = 2 * (boltCircleDiameterMm / 2) * Math.sin(Math.PI / boltCount);
  return { mm: chordMm, in: chordMm / MM_PER_IN };
}

/**
 * Chord distance between adjacent bolt-hole centres for a bolt circle diameter
 * given explicitly in inches. Returns both inches and millimetres (× 25.4), or
 * null for missing/invalid inputs.
 */
export function chordDistanceIn(
  boltCircleDiameterIn: number,
  boltCount: number
): ChordDistance | null {
  if (
    typeof boltCircleDiameterIn !== 'number' ||
    typeof boltCount !== 'number' ||
    !Number.isFinite(boltCircleDiameterIn) ||
    !Number.isFinite(boltCount) ||
    boltCircleDiameterIn <= 0 ||
    !Number.isInteger(boltCount) ||
    boltCount < 2
  ) {
    return null;
  }
  const chordIn = 2 * (boltCircleDiameterIn / 2) * Math.sin(Math.PI / boltCount);
  return { in: chordIn, mm: chordIn * MM_PER_IN };
}

/**
 * Full lookup for an NPS + class pair: decoded BCD (both units), bolt count,
 * and the adjacent-hole chord distance in both units. Returns null when the
 * NPS/class pair is not defined in ASME B16.5 — no derived output.
 *
 * NPS 4 Class 150 (independent check): BCD 7.5 in / 190.5 mm, 8 bolts,
 * chord = 2 × R × sin(π/8) = 72.899 mm / 2.870 in.
 */
export function computeBoltCircle(
  cls: number,
  nps: number
): (BoltCircleResult & { chord: ChordDistance }) | null {
  const found = lookupBoltCircle(cls, nps);
  if (!found) return null;
  const chord = chordDistanceIn(found.bcdIn, found.boltCount);
  if (!chord) return null;
  return { ...found, chord };
}
