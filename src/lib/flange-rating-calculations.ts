/**
 * ASME B16.5 pressure–temperature rating selection — pure functions only.
 *
 * Two entry points, both directly importable from an .astro page:
 *
 *   1. getRatingsByCelsius(groupId, tempC)   / getRatingsByFahrenheit(groupId, tempF)
 *        material group + temperature → allowable pressure of every Class
 *        (150, 300, 600, 900, 1500, 2500) in psi and bar.
 *
 *   2. minClassForPressure(groupId, tempC, target, unit)
 *        material group + temperature + design pressure → the smallest Class
 *        that is rated for it, plus the full list of acceptable Classes.
 *
 * Behaviour at the edges
 * ----------------------
 *  - An unknown material group, a non-numeric input, or a temperature outside
 *    the tabulated range returns `ok: false` with a status of 'unknown-group',
 *    'invalid-input', 'below-range' or 'above-range'. Nothing is extrapolated
 *    and nothing throws.
 *  - A temperature between two tabulated nodes is served by the next-higher
 *    node (status stays 'ok', `stepped` is true). This is conservative: the
 *    allowable pressure falls as temperature rises.
 *  - A target pressure above the Class 2500 rating at that temperature returns
 *    status 'no-class' (B16.5 does not cover the duty).
 *
 * Scope: ASME B16.5 only — no B16.47 data is used.
 */

import {
  BAR_TO_PSI,
  FLANGE_CLASSES,
  MATERIAL_GROUPS,
  PSI_TO_BAR,
  RATING_SCOPE,
  RATING_STANDARD,
  getMaterialGroup,
} from '../data/flange-pt-ratings';
import type { FlangeClass, PtMaterialGroup, PtRatingRow } from '../data/flange-pt-ratings';

export {
  BAR_TO_PSI,
  FLANGE_CLASSES,
  MATERIAL_GROUPS,
  PSI_TO_BAR,
  RATING_SCOPE,
  RATING_STANDARD,
  getMaterialGroup,
};
export type { FlangeClass };

const EPS = 1e-6;

export type RatingStatus = 'ok' | 'unknown-group' | 'invalid-input' | 'below-range' | 'above-range';
export type SelectionStatus = RatingStatus | 'no-class';
export type PressureUnit = 'bar' | 'psi' | 'MPa';

export interface ClassRating {
  cls: FlangeClass;
  /** Allowable pressure, psi gauge */
  psi: number;
  /** Allowable pressure, bar */
  bar: number;
}

export interface RatingResult {
  ok: boolean;
  status: RatingStatus;
  groupId: string;
  groupLabel: string;
  /** Requested temperature, °C */
  tempC: number;
  /** Requested temperature, °F */
  tempF: number;
  /** Tabulated node actually used, °C (null when out of range) */
  nodeC: number | null;
  /** Tabulated node actually used, °F (null when out of range) */
  nodeF: number | null;
  /** True when the request fell between nodes and the next-higher node was used */
  stepped: boolean;
  /** Allowable pressure per class, ascending by class; empty when out of range */
  classes: ClassRating[];
  message: string;
}

export interface ClassSelectionResult {
  ok: boolean;
  status: SelectionStatus;
  groupId: string;
  groupLabel: string;
  tempC: number;
  tempF: number;
  nodeC: number | null;
  nodeF: number | null;
  stepped: boolean;
  /** Target pressure as entered */
  targetValue: number;
  targetUnit: PressureUnit;
  targetBar: number;
  targetPsi: number;
  /** Smallest class whose rating meets the target, null if none */
  minimumClass: FlangeClass | null;
  /** Every class whose rating meets the target, ascending */
  acceptableClasses: FlangeClass[];
  /** Per-class ratings at the governing temperature */
  classes: ClassRating[];
  message: string;
}

/* ------------------------------------------------------------------ */
/* Unit helpers                                                        */
/* ------------------------------------------------------------------ */

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function psiToBar(psi: number): number {
  return round(psi * PSI_TO_BAR, 2);
}

export function barToPsi(bar: number): number {
  return round(bar * BAR_TO_PSI, 2);
}

export function cToF(celsius: number): number {
  return round((celsius * 9) / 5 + 32, 1);
}

export function fToC(fahrenheit: number): number {
  return round(((fahrenheit - 32) * 5) / 9, 1);
}

/** Convert a pressure in the given unit to bar. */
export function toBar(value: number, unit: PressureUnit = 'bar'): number {
  switch (unit) {
    case 'psi':
      return value * PSI_TO_BAR;
    case 'MPa':
      return value * 10;
    default:
      return value;
  }
}

function fmt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/* ------------------------------------------------------------------ */
/* Internal lookup                                                     */
/* ------------------------------------------------------------------ */

function baseResult(groupId: string, tempC: number, tempF: number, group?: PtMaterialGroup): RatingResult {
  return {
    ok: false,
    status: 'invalid-input',
    groupId,
    groupLabel: group ? group.label : `Group ${groupId}`,
    tempC: round(tempC, 1),
    tempF: round(tempF, 1),
    nodeC: null,
    nodeF: null,
    stepped: false,
    classes: [],
    message: '',
  };
}

/** First node at or above the requested temperature (conservative step-up). */
function nodeFor(group: PtMaterialGroup, tempC: number): { row: PtRatingRow; stepped: boolean } {
  let index = group.rows.findIndex((row) => row.tempC >= tempC - EPS);
  if (index < 0) index = group.rows.length - 1;
  const row = group.rows[index];
  return { row, stepped: row.tempC > tempC + EPS };
}

function evaluate(groupId: string, tempC: number, tempF: number): RatingResult {
  const group = getMaterialGroup(groupId);
  const result = baseResult(groupId, tempC, tempF, group);

  if (!group) {
    return {
      ...result,
      status: 'unknown-group',
      message: `Unknown material group "${groupId}". Supported ${RATING_STANDARD} groups: ${MATERIAL_GROUPS.map((g) => g.id).join(', ')}.`,
    };
  }

  if (tempC < group.minTempC - EPS) {
    return {
      ...result,
      status: 'below-range',
      message: `${fmt(round(tempC, 1))} °C is below the tabulated range for group ${group.id} (minimum ${group.minTempC} °C / ${group.rows[0].tempF} °F).`,
    };
  }

  if (tempC > group.maxTempC + EPS) {
    const last = group.rows[group.rows.length - 1];
    return {
      ...result,
      status: 'above-range',
      message: `${fmt(round(tempC, 1))} °C is above the tabulated range for group ${group.id} (maximum ${group.maxTempC} °C / ${last.tempF} °F). Ratings are not extrapolated.`,
    };
  }

  const { row, stepped } = nodeFor(group, tempC);
  const classes: ClassRating[] = FLANGE_CLASSES.map((cls, i) => {
    const psi = row.psi[i];
    return { cls, psi, bar: psiToBar(psi) };
  });

  const message = stepped
    ? `${fmt(round(tempC, 1))} °C is between tabulated nodes, so the next-higher node ${row.tempC} °C (${row.tempF} °F) governs — allowable pressure falls as temperature rises.`
    : `Ratings at the tabulated node ${row.tempC} °C (${row.tempF} °F).`;

  return {
    ...result,
    ok: true,
    status: 'ok',
    nodeC: row.tempC,
    nodeF: row.tempF,
    stepped,
    classes,
    message,
  };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/** Material group + temperature in °C → allowable pressure of every Class. */
export function getRatingsByCelsius(groupId: string, tempC: number): RatingResult {
  if (!Number.isFinite(tempC)) {
    return { ...baseResult(groupId, NaN, NaN), message: 'Temperature must be a finite number in °C.' };
  }
  return evaluate(groupId, tempC, (tempC * 9) / 5 + 32);
}

/** Material group + temperature in °F → allowable pressure of every Class. */
export function getRatingsByFahrenheit(groupId: string, tempF: number): RatingResult {
  if (!Number.isFinite(tempF)) {
    return { ...baseResult(groupId, NaN, NaN), message: 'Temperature must be a finite number in °F.' };
  }
  return evaluate(groupId, ((tempF - 32) * 5) / 9, tempF);
}

function selectClass(
  rating: RatingResult,
  target: number,
  unit: PressureUnit,
): ClassSelectionResult {
  const targetBar = round(toBar(target, unit), 2);
  const base: ClassSelectionResult = {
    ok: false,
    status: rating.status,
    groupId: rating.groupId,
    groupLabel: rating.groupLabel,
    tempC: rating.tempC,
    tempF: rating.tempF,
    nodeC: rating.nodeC,
    nodeF: rating.nodeF,
    stepped: rating.stepped,
    targetValue: target,
    targetUnit: unit,
    targetBar: Number.isFinite(targetBar) ? targetBar : NaN,
    targetPsi: Number.isFinite(targetBar) ? round(targetBar * BAR_TO_PSI, 0) : NaN,
    minimumClass: null,
    acceptableClasses: [],
    classes: rating.classes,
    message: rating.message,
  };

  if (!Number.isFinite(target) || target <= 0) {
    return { ...base, ok: false, status: 'invalid-input', message: 'Enter a target pressure greater than zero.' };
  }

  if (!rating.ok) return base;

  const acceptable = rating.classes.filter((entry) => entry.bar + EPS >= base.targetBar);

  if (acceptable.length === 0) {
    const top = rating.classes[rating.classes.length - 1];
    return {
      ...base,
      ok: false,
      status: 'no-class',
      message: `Class ${top.cls} is rated ${top.bar} bar (${top.psi} psi) at ${rating.nodeC} °C — below the ${fmt(base.targetBar)} bar requested. ASME B16.5 does not cover this duty; use a higher-rated component or reduce the design temperature.`,
    };
  }

  const minimum = acceptable[0];
  return {
    ...base,
    ok: true,
    status: 'ok',
    minimumClass: minimum.cls,
    acceptableClasses: acceptable.map((entry) => entry.cls),
    message: `At ${rating.nodeC} °C (${rating.nodeF} °F), Class ${minimum.cls} is the smallest ASME B16.5 class rated for ${fmt(base.targetBar)} bar (${fmt(base.targetPsi)} psi) — it allows ${minimum.bar} bar (${minimum.psi} psi).`,
  };
}

/** Material group + temperature (°C) + target pressure → smallest Class that meets it. */
export function minClassForPressure(
  groupId: string,
  tempC: number,
  target: number,
  unit: PressureUnit = 'bar',
): ClassSelectionResult {
  return selectClass(getRatingsByCelsius(groupId, tempC), target, unit);
}

/** Material group + temperature (°F) + target pressure → smallest Class that meets it. */
export function minClassForPressureF(
  groupId: string,
  tempF: number,
  target: number,
  unit: PressureUnit = 'bar',
): ClassSelectionResult {
  return selectClass(getRatingsByFahrenheit(groupId, tempF), target, unit);
}
