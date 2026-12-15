/**
 * Steel pipe weight quick-reference data derived from ASME B36.10M dimensions.
 *
 * The dimension source remains the single source of truth. Weight values use
 * the quick-reference formula W = (OD - t) × t × 0.02461, with OD and wall
 * thickness in millimetres, and the site's requested kg/m to lb/ft factor.
 */
import { PIPE_DATA } from '../data/pipe-dimensions';

export const QUICK_REFERENCE_SCHEDULE_IDS = [
  'SCH10',
  'SCH40',
  'SCH80',
  'SCH160',
] as const;

export type QuickReferenceScheduleId =
  (typeof QUICK_REFERENCE_SCHEDULE_IDS)[number];

export const QUICK_REFERENCE_MIN_NPS = 0.5;
export const QUICK_REFERENCE_MAX_NPS = 24;
export const MM_PER_INCH = 25.4;
export const PIPE_WEIGHT_COEFFICIENT_KG_M = 0.02461;
export const KG_M_TO_LB_FT = 0.671969;

export interface PipeWeightReferenceRow {
  nps: number;
  npsLabel: string;
  scheduleId: QuickReferenceScheduleId;
  scheduleLabel: string;
  odMm: number;
  odIn: number;
  wallThicknessMm: number;
  wallThicknessIn: number;
  kgPerMeter: number;
  lbPerFoot: number;
}

/** Calculate steel pipe weight in kg/m using millimetre dimensions. */
export function pipeWeightKgPerMeter(
  odMm: number,
  wallThicknessMm: number
): number {
  return (
    (odMm - wallThicknessMm) *
    wallThicknessMm *
    PIPE_WEIGHT_COEFFICIENT_KG_M
  );
}

/** Convert kilograms per metre to pounds per foot (weight per foot, wpf). */
export function kgPerMeterToLbPerFoot(kgPerMeter: number): number {
  return kgPerMeter * KG_M_TO_LB_FT;
}

function buildReferenceRows(): PipeWeightReferenceRow[] {
  const rows: PipeWeightReferenceRow[] = [];

  for (const pipe of PIPE_DATA) {
    if (
      pipe.nps < QUICK_REFERENCE_MIN_NPS ||
      pipe.nps > QUICK_REFERENCE_MAX_NPS
    ) {
      continue;
    }

    for (const scheduleId of QUICK_REFERENCE_SCHEDULE_IDS) {
      const schedule = pipe.schedules.find(
        (candidate) =>
          candidate.id === scheduleId && candidate.wallThickness > 0
      );

      if (!schedule) continue;

      const kgPerMeter = pipeWeightKgPerMeter(
        pipe.od,
        schedule.wallThickness
      );

      rows.push({
        nps: pipe.nps,
        npsLabel: pipe.label,
        scheduleId,
        scheduleLabel: schedule.label,
        odMm: pipe.od,
        odIn: pipe.od / MM_PER_INCH,
        wallThicknessMm: schedule.wallThickness,
        wallThicknessIn: schedule.wallThickness / MM_PER_INCH,
        kgPerMeter,
        lbPerFoot: kgPerMeterToLbPerFoot(kgPerMeter),
      });
    }
  }

  return rows;
}

/**
 * All defined SCH 10/40/80/160 combinations from NPS 1/2" through NPS 24".
 * Values remain unrounded so lb/ft is always kg/m multiplied by KG_M_TO_LB_FT.
 */
export const PIPE_WEIGHT_REFERENCE_ROWS: readonly PipeWeightReferenceRow[] =
  buildReferenceRows();

export interface PipeScheduleWeightComparison {
  scheduleId: QuickReferenceScheduleId;
  scheduleLabel: string;
  wallThicknessMm: number;
  wallThicknessIn: number;
  kgPerMeter: number;
  lbPerFoot: number;
  /** This schedule's wall thickness minus the same-NPS SCH 40 wall. */
  deltaWallThicknessMm: number;
  deltaWallThicknessIn: number;
  /** This schedule's weight minus the same-NPS SCH 40 weight. */
  deltaKgPerMeter: number;
  deltaLbPerFoot: number;
  deltaPercent: number;
}

export interface PipeNpsWeightComparison {
  nps: number;
  npsLabel: string;
  odMm: number;
  odIn: number;
  baselineScheduleId: 'SCH40';
  baseline: PipeWeightReferenceRow;
  rows: readonly PipeWeightReferenceRow[];
  scheduleComparisons: readonly PipeScheduleWeightComparison[];
}

function buildNpsComparisons(): PipeNpsWeightComparison[] {
  const comparisons: PipeNpsWeightComparison[] = [];

  for (const pipe of PIPE_DATA) {
    if (
      pipe.nps < QUICK_REFERENCE_MIN_NPS ||
      pipe.nps > QUICK_REFERENCE_MAX_NPS
    ) {
      continue;
    }

    const rows = PIPE_WEIGHT_REFERENCE_ROWS.filter(
      (row) => row.nps === pipe.nps
    );
    const baseline = rows.find((row) => row.scheduleId === 'SCH40');

    if (!baseline) continue;

    comparisons.push({
      nps: pipe.nps,
      npsLabel: pipe.label,
      odMm: pipe.od,
      odIn: pipe.od / MM_PER_INCH,
      baselineScheduleId: 'SCH40',
      baseline,
      rows,
      scheduleComparisons: rows.map((row) => ({
        scheduleId: row.scheduleId,
        scheduleLabel: row.scheduleLabel,
        wallThicknessMm: row.wallThicknessMm,
        wallThicknessIn: row.wallThicknessIn,
        kgPerMeter: row.kgPerMeter,
        lbPerFoot: row.lbPerFoot,
        deltaWallThicknessMm:
          row.wallThicknessMm - baseline.wallThicknessMm,
        deltaWallThicknessIn:
          row.wallThicknessIn - baseline.wallThicknessIn,
        deltaKgPerMeter: row.kgPerMeter - baseline.kgPerMeter,
        deltaLbPerFoot: row.lbPerFoot - baseline.lbPerFoot,
        deltaPercent:
          ((row.kgPerMeter - baseline.kgPerMeter) / baseline.kgPerMeter) *
          100,
      })),
    });
  }

  return comparisons;
}

/** Same-NPS wall and weight differences, using SCH 40 as the baseline. */
export const PIPE_WEIGHT_NPS_COMPARISONS: readonly PipeNpsWeightComparison[] =
  buildNpsComparisons();
