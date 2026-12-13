/**
 * ASME B16.9 butt-weld fitting baseline weights — one row per nominal pipe
 * size (NPS), in kilograms per fitting.
 *
 * BASIS OF EVERY VALUE IN THIS TABLE
 *  - Standard:   ASME B16.9 factory-made wrought butt-welding fittings —
 *                long-radius 90° elbow, long-radius 45° elbow, equal tee,
 *                concentric reducer.
 *  - Ends:       ASME B16.9 butt-weld ends (weld bevels), NOT flanged ends.
 *  - Schedule:   SCH 40 wall per ASME B36.10M. SCH STD is dimensionally
 *                identical to SCH 40, so the same baseline applies.
 *  - Material:   carbon steel (ASTM A234 WPB fitting / A106 pipe),
 *                density 7,850 kg/m³.
 *  - Facing:     NO flange facing allowance — no raised face, no gasket
 *                face, no flange hub or bolt-circle metal is included.
 *  - Unit:       kilograms per piece (kg/pc).
 *
 * HOW THE VALUES WERE OBTAINED
 *  The NPS 1/2–12 numbers are the catalog-calibrated SCH 40 carbon-steel
 *  weights already carried by this site:
 *    - 90° LR elbow   → elbow-dimensions.ts  (LR90_KG.sch40)
 *    - 45° LR elbow   → 0.6 × the 90° LR value (the geometry factor used by
 *                       elbow-calculations.ts; ASME B16.9 45° elbows are
 *                       long-radius only)
 *    - equal tee      → tee-dimensions.ts    (EQUAL_TEE_SCH40_KG)
 *    - conc. reducer  → reducer-dimensions.ts (CON_SCH40_KG, see
 *                       `reducerPair` on each row for the large × small
 *                       combination the value belongs to)
 *
 *  NPS 14–24 are NOT catalog values in those tables. They are extrapolated
 *  from the NPS 12 reference entry with metal volume ∝ NPS² (the same rule
 *  the elbow, tee and reducer calculation engines apply), so they are
 *  estimates and are marked as such on the row.
 *
 *  Reducer baseline: a reducer needs two sizes. Each row gives the
 *  concentric reducer that reduces from the row NPS to the next smaller NPS
 *  in the ASME B16.9 size range; where that exact pair is not catalogued the
 *  nearest catalogued pair for the large end is used and named in
 *  `reducerPair`. The NPS 1/2 row has no smaller size below it, so its value
 *  is an extrapolation below the 3/4 × 1/2 catalog entry.
 *
 *  This table is a BASELINE only. Schedule, material and reducer size pair
 *  changes are applied by the calculators in src/lib — open the relevant
 *  calculator for the exact weight.
 */

export interface FittingWeightBaselineRow {
  /** Nominal pipe size, inches (e.g. 0.5 = NPS 1/2) */
  nps: number;
  /** Display label for the NPS, e.g. '1-1/2"' */
  npsLabel: string;
  /** 90° long-radius elbow, kg/pc — SCH 40 carbon steel, butt-weld ends */
  elbow90LrKg: number;
  /** 45° long-radius elbow, kg/pc — SCH 40 carbon steel, butt-weld ends */
  elbow45LrKg: number;
  /** Equal tee, kg/pc — SCH 40 carbon steel, butt-weld ends */
  equalTeeKg: number;
  /** Concentric reducer, kg/pc — SCH 40 carbon steel, butt-weld ends */
  concentricReducerKg: number;
  /** Large × small NPS the reducer baseline belongs to */
  reducerPair: string;
  /** True when the row is extrapolated rather than catalog-calibrated */
  extrapolated: boolean;
}

/** Basis statement shared by every row — safe to render next to the table */
export const FITTING_WEIGHT_BASIS = {
  standard: 'ASME B16.9',
  ends: 'Butt-weld ends',
  schedule: 'SCH 40',
  material: 'Carbon steel (ASTM A234 WPB / A106)',
  densityKgM3: 7850,
  facing: 'No flange facing allowance',
  unit: 'kg/pc',
} as const;

/**
 * Stable baseline table, NPS 1/2 through NPS 24 in ascending order.
 * Weights in kg per piece; see the module header for the full basis.
 */
export const FITTING_WEIGHT_BASELINE: FittingWeightBaselineRow[] = [
  { nps: 0.5,  npsLabel: '1/2"',    elbow90LrKg: 0.2,   elbow45LrKg: 0.12,  equalTeeKg: 0.3,   concentricReducerKg: 0.07, reducerPair: 'Extrapolated below 3/4 × 1/2', extrapolated: false },
  { nps: 0.75, npsLabel: '3/4"',    elbow90LrKg: 0.3,   elbow45LrKg: 0.18,  equalTeeKg: 0.5,   concentricReducerKg: 0.15, reducerPair: '3/4 × 1/2',   extrapolated: false },
  { nps: 1,    npsLabel: '1"',      elbow90LrKg: 0.5,   elbow45LrKg: 0.3,   equalTeeKg: 0.8,   concentricReducerKg: 0.18, reducerPair: '1 × 3/4',     extrapolated: false },
  { nps: 1.25, npsLabel: '1-1/4"',  elbow90LrKg: 0.8,   elbow45LrKg: 0.48,  equalTeeKg: 1.2,   concentricReducerKg: 0.3,  reducerPair: '1-1/4 × 1',   extrapolated: false },
  { nps: 1.5,  npsLabel: '1-1/2"',  elbow90LrKg: 1.1,   elbow45LrKg: 0.66,  equalTeeKg: 1.6,   concentricReducerKg: 0.4,  reducerPair: '1-1/2 × 1',   extrapolated: false },
  { nps: 2,    npsLabel: '2"',      elbow90LrKg: 1.8,   elbow45LrKg: 1.08,  equalTeeKg: 2.5,   concentricReducerKg: 0.45, reducerPair: '2 × 1-1/2',   extrapolated: false },
  { nps: 2.5,  npsLabel: '2-1/2"',  elbow90LrKg: 3.0,   elbow45LrKg: 1.8,   equalTeeKg: 4.0,   concentricReducerKg: 0.7,  reducerPair: '2-1/2 × 2',   extrapolated: false },
  { nps: 3,    npsLabel: '3"',      elbow90LrKg: 4.5,   elbow45LrKg: 2.7,   equalTeeKg: 6.0,   concentricReducerKg: 0.8,  reducerPair: '3 × 2-1/2',   extrapolated: false },
  { nps: 4,    npsLabel: '4"',      elbow90LrKg: 8.0,   elbow45LrKg: 4.8,   equalTeeKg: 10.0,  concentricReducerKg: 1.3,  reducerPair: '4 × 3',       extrapolated: false },
  { nps: 6,    npsLabel: '6"',      elbow90LrKg: 18.0,  elbow45LrKg: 10.8,  equalTeeKg: 22.0,  concentricReducerKg: 2.5,  reducerPair: '6 × 4',       extrapolated: false },
  { nps: 8,    npsLabel: '8"',      elbow90LrKg: 32.0,  elbow45LrKg: 19.2,  equalTeeKg: 40.0,  concentricReducerKg: 4.0,  reducerPair: '8 × 6',       extrapolated: false },
  { nps: 10,   npsLabel: '10"',     elbow90LrKg: 55.0,  elbow45LrKg: 33.0,  equalTeeKg: 70.0,  concentricReducerKg: 6.0,  reducerPair: '10 × 8',      extrapolated: false },
  { nps: 12,   npsLabel: '12"',     elbow90LrKg: 85.0,  elbow45LrKg: 51.0,  equalTeeKg: 110.0, concentricReducerKg: 8.5,  reducerPair: '12 × 10',     extrapolated: false },
  // NPS 14–24: extrapolated from NPS 12 with metal volume ∝ NPS²
  { nps: 14,   npsLabel: '14"',     elbow90LrKg: 115.7, elbow45LrKg: 69.4,  equalTeeKg: 149.7, concentricReducerKg: 11.6, reducerPair: '14 × 12',     extrapolated: true },
  { nps: 16,   npsLabel: '16"',     elbow90LrKg: 151.1, elbow45LrKg: 90.7,  equalTeeKg: 195.6, concentricReducerKg: 15.1, reducerPair: '16 × 14',     extrapolated: true },
  { nps: 18,   npsLabel: '18"',     elbow90LrKg: 191.3, elbow45LrKg: 114.8, equalTeeKg: 247.5, concentricReducerKg: 19.1, reducerPair: '18 × 16',     extrapolated: true },
  { nps: 20,   npsLabel: '20"',     elbow90LrKg: 236.1, elbow45LrKg: 141.7, equalTeeKg: 305.6, concentricReducerKg: 23.6, reducerPair: '20 × 18',     extrapolated: true },
  { nps: 24,   npsLabel: '24"',     elbow90LrKg: 340.0, elbow45LrKg: 204.0, equalTeeKg: 440.0, concentricReducerKg: 34.0, reducerPair: '24 × 20',     extrapolated: true },
];
