/**
 * Gasket dimensional reference data (metric, mm) used by the gasket weight
 * calculator and its chart sections.
 *
 * Families
 *  - spiral wound (ASME B16.20): winding ID/OD, inner-ring ID and centering
 *    (outer) ring OD for ASME B16.5 Class 150-2500 flanges,
 *  - ring joint (ASME B16.20): RX (API 6B) and BX (API 6BX) rings with pitch
 *    diameter P, flat width A and height H,
 *  - non-metallic (ASME B16.21): full-face (FF) and raised-face ring (RF) cut
 *    gaskets, default thickness 1/16 in (1.6 mm).
 *
 * Provenance / caveat
 *  The tables are a reference compilation assembled from the ASME B16.5 flange
 *  geometry already shipped in src/data/flange-dimensions.ts (pipe OD and bore,
 *  raised face diameter, bolt circle and bolt hole diameter) and the
 *  ASME B16.20 / B16.21 dimensioning rules:
 *   - winding ID = pipe OD + 1.6 mm clearance
 *   - winding radial width 6.4 mm (NPS <= 1), 11.1 mm (1-1/4-3), 14.3 mm (4-12),
 *     19.1 mm (14-24) for Class 150/300; 9.5 / 16.0 / 19.1 mm for Class 600+
 *   - Class 150/300 winding OD is capped inside the raised face (RF - 1.6 mm)
 *   - Class 600+ winding OD is capped 6.4-12.7 mm inside the centering ring
 *   - centering (outer) ring OD = bolt circle - bolt hole diameter; ring ID =
 *     winding OD; inner ring ID = pipe bore + 1.6 mm, inner ring OD = winding ID
 *   - FF gasket OD = flange OD - 1.6 mm, ID = flange bore; RF ring gasket ID =
 *     pipe OD + 1.6 mm, OD = raised face - 1.6 mm
 *   - ring joint RX: H = 15.9 mm, BX: H = 19.1 mm, envelope OD/ID = P +/- A
 *  Values are rounded to 0.1 mm and are intended for estimating weights and
 *  sizing checks. Always confirm against the current standard tables or the
 *  manufacturer drawing before cutting metal.
 */

export type GasketFamily = 'spiral-wound' | 'ring-joint' | 'non-metallic';
export type SpiralWoundStyle = 'CG' | 'CGI' | 'CGO' | 'CGIO';
export type NonMetallicStyle = 'FF' | 'RF';
export type RingJointSeries = 'RX' | 'BX';
export type RingJointShape = 'octagonal' | 'oval';

/** Winding thickness per ASME B16.20 (0.175 in for NPS 1/2-24). */
export const SPIRAL_WOUND_WINDING_THICKNESS_MM = 4.5;
/** Inner rings are the same thickness as the winding (0.175 in). */
export const SPIRAL_WOUND_INNER_RING_THICKNESS_MM = 4.5;
/** Centering (outer) rings are 0.125 in thick. */
export const SPIRAL_WOUND_OUTER_RING_THICKNESS_MM = 3.2;
/** Default non-metallic sheet thickness (1/16 in). */
export const NON_METALLIC_DEFAULT_THICKNESS_MM = 1.6;

/* ================================================================== */
/* Spiral wound gaskets (ASME B16.20)                                  */
/* ================================================================== */

export interface SpiralWoundRow {
  pressureClass: number;
  nps: number;
  npsLabel: string;
  /** Winding inner diameter d2 (mm). */
  windingId: number;
  /** Winding outer diameter d3 (mm). */
  windingOd: number;
  /** Inner ring inner diameter d1 (mm); inner ring OD = winding ID. */
  innerRingId: number;
  /** Centering (outer) ring outer diameter d4 (mm); ring ID = winding OD. */
  outerRingOd: number;
}

export const SPIRAL_WOUND_STYLES: { id: SpiralWoundStyle; name: string; desc: string }[] = [
  { id: 'CG',   name: 'CG — basic winding',                 desc: 'Winding only, no inner or outer ring.' },
  { id: 'CGI',  name: 'CGI — winding + inner ring',         desc: 'Inner ring fitted inside the winding (IR).' },
  { id: 'CGO',  name: 'CGO — winding + centering ring',     desc: 'Outer ring locates the gasket on the bolt circle (OR).' },
  { id: 'CGIO', name: 'CGI/O — winding + inner + outer ring', desc: 'Common for Class 600 and above (IR + OR).' },
];

export const SPIRAL_WOUND_CLASSES: number[] = [150, 300, 600, 900, 1500, 2500];

export const SPIRAL_WOUND_ROWS: SpiralWoundRow[] = [
  // ---- Class 150: NPS 1/2" - 24" ----------------------------------------
  { pressureClass: 150, nps: 0.5,  npsLabel: '1/2"',   windingId: 22.9,  windingOd: 33.3,  innerRingId: 17.4,  outerRingOd: 44.4 },
  { pressureClass: 150, nps: 0.75, npsLabel: '3/4"',   windingId: 28.3,  windingOd: 41.1,  innerRingId: 22.5,  outerRingOd: 54.0 },
  { pressureClass: 150, nps: 1,    npsLabel: '1"',     windingId: 35.0,  windingOd: 47.8,  innerRingId: 28.2,  outerRingOd: 63.5 },
  { pressureClass: 150, nps: 1.5,  npsLabel: '1-1/2"', windingId: 49.9,  windingOd: 71.4,  innerRingId: 42.5,  outerRingOd: 82.5 },
  { pressureClass: 150, nps: 2,    npsLabel: '2"',     windingId: 61.9,  windingOd: 84.1,  innerRingId: 54.1,  outerRingOd: 101.6 },
  { pressureClass: 150, nps: 3,    npsLabel: '3"',     windingId: 90.5,  windingOd: 112.7, innerRingId: 79.5,  outerRingOd: 133.3 },
  { pressureClass: 150, nps: 4,    npsLabel: '4"',     windingId: 115.9, windingOd: 144.5, innerRingId: 103.9, outerRingOd: 171.4 },
  { pressureClass: 150, nps: 6,    npsLabel: '6"',     windingId: 169.9, windingOd: 198.5, innerRingId: 155.7, outerRingOd: 219.1 },
  { pressureClass: 150, nps: 8,    npsLabel: '8"',     windingId: 220.7, windingOd: 249.3, innerRingId: 204.3, outerRingOd: 276.3 },
  { pressureClass: 150, nps: 10,   npsLabel: '10"',    windingId: 274.6, windingOd: 303.2, innerRingId: 256.1, outerRingOd: 336.6 },
  { pressureClass: 150, nps: 12,   npsLabel: '12"',    windingId: 325.4, windingOd: 354.0, innerRingId: 306.3, outerRingOd: 406.4 },
  { pressureClass: 150, nps: 14,   npsLabel: '14"',    windingId: 357.2, windingOd: 395.4, innerRingId: 338.1, outerRingOd: 447.7 },
  { pressureClass: 150, nps: 16,   npsLabel: '16"',    windingId: 408.0, windingOd: 446.2, innerRingId: 388.9, outerRingOd: 511.2 },
  { pressureClass: 150, nps: 18,   npsLabel: '18"',    windingId: 458.8, windingOd: 497.0, innerRingId: 439.7, outerRingOd: 546.1 },
  { pressureClass: 150, nps: 20,   npsLabel: '20"',    windingId: 509.6, windingOd: 547.8, innerRingId: 490.5, outerRingOd: 603.2 },
  { pressureClass: 150, nps: 24,   npsLabel: '24"',    windingId: 611.2, windingOd: 649.4, innerRingId: 592.1, outerRingOd: 714.4 },

  // ---- Class 300: NPS 1/2" - 24" ----------------------------------------
  { pressureClass: 300, nps: 0.5,  npsLabel: '1/2"',   windingId: 22.9,  windingOd: 33.3,  innerRingId: 17.4,  outerRingOd: 50.8 },
  { pressureClass: 300, nps: 0.75, npsLabel: '3/4"',   windingId: 28.3,  windingOd: 41.1,  innerRingId: 22.5,  outerRingOd: 66.7 },
  { pressureClass: 300, nps: 1,    npsLabel: '1"',     windingId: 35.0,  windingOd: 47.8,  innerRingId: 28.2,  outerRingOd: 69.8 },
  { pressureClass: 300, nps: 1.5,  npsLabel: '1-1/2"', windingId: 49.9,  windingOd: 71.4,  innerRingId: 42.5,  outerRingOd: 95.2 },
  { pressureClass: 300, nps: 2,    npsLabel: '2"',     windingId: 61.9,  windingOd: 84.1,  innerRingId: 54.1,  outerRingOd: 107.9 },
  { pressureClass: 300, nps: 3,    npsLabel: '3"',     windingId: 90.5,  windingOd: 112.7, innerRingId: 79.5,  outerRingOd: 146.1 },
  { pressureClass: 300, nps: 4,    npsLabel: '4"',     windingId: 115.9, windingOd: 144.5, innerRingId: 103.9, outerRingOd: 177.8 },
  { pressureClass: 300, nps: 6,    npsLabel: '6"',     windingId: 169.9, windingOd: 198.5, innerRingId: 155.7, outerRingOd: 247.7 },
  { pressureClass: 300, nps: 8,    npsLabel: '8"',     windingId: 220.7, windingOd: 249.3, innerRingId: 204.3, outerRingOd: 304.8 },
  { pressureClass: 300, nps: 10,   npsLabel: '10"',    windingId: 274.6, windingOd: 303.2, innerRingId: 256.1, outerRingOd: 358.8 },
  { pressureClass: 300, nps: 12,   npsLabel: '12"',    windingId: 325.4, windingOd: 354.0, innerRingId: 306.3, outerRingOd: 419.0 },
  { pressureClass: 300, nps: 14,   npsLabel: '14"',    windingId: 357.2, windingOd: 395.4, innerRingId: 338.1, outerRingOd: 482.6 },
  { pressureClass: 300, nps: 16,   npsLabel: '16"',    windingId: 408.0, windingOd: 446.2, innerRingId: 388.9, outerRingOd: 536.6 },
  { pressureClass: 300, nps: 18,   npsLabel: '18"',    windingId: 458.8, windingOd: 497.0, innerRingId: 439.7, outerRingOd: 593.7 },
  { pressureClass: 300, nps: 20,   npsLabel: '20"',    windingId: 509.6, windingOd: 547.8, innerRingId: 490.5, outerRingOd: 644.5 },
  { pressureClass: 300, nps: 24,   npsLabel: '24"',    windingId: 611.2, windingOd: 649.4, innerRingId: 592.1, outerRingOd: 771.5 },

  // ---- Class 600: NPS 1/2" - 12" ----------------------------------------
  { pressureClass: 600, nps: 0.5, npsLabel: '1/2"', windingId: 22.9,  windingOd: 38.0,  innerRingId: 17.4,  outerRingOd: 50.8 },
  { pressureClass: 600, nps: 1,   npsLabel: '1"',   windingId: 35.0,  windingOd: 54.0,  innerRingId: 28.2,  outerRingOd: 69.8 },
  { pressureClass: 600, nps: 2,   npsLabel: '2"',   windingId: 61.9,  windingOd: 93.9,  innerRingId: 54.1,  outerRingOd: 107.9 },
  { pressureClass: 600, nps: 4,   npsLabel: '4"',   windingId: 115.9, windingOd: 154.1, innerRingId: 103.9, outerRingOd: 187.3 },
  { pressureClass: 600, nps: 6,   npsLabel: '6"',   windingId: 169.9, windingOd: 208.1, innerRingId: 155.7, outerRingOd: 260.3 },
  { pressureClass: 600, nps: 8,   npsLabel: '8"',   windingId: 220.7, windingOd: 258.9, innerRingId: 204.3, outerRingOd: 314.3 },
  { pressureClass: 600, nps: 12,  npsLabel: '12"',  windingId: 325.4, windingOd: 363.6, innerRingId: 306.3, outerRingOd: 447.7 },

  // ---- Class 900: NPS 1/2" - 12" ----------------------------------------
  { pressureClass: 900, nps: 0.5, npsLabel: '1/2"', windingId: 22.9,  windingOd: 41.9,  innerRingId: 17.4,  outerRingOd: 60.4 },
  { pressureClass: 900, nps: 1,   npsLabel: '1"',   windingId: 35.0,  windingOd: 54.0,  innerRingId: 28.2,  outerRingOd: 76.2 },
  { pressureClass: 900, nps: 2,   npsLabel: '2"',   windingId: 61.9,  windingOd: 93.9,  innerRingId: 54.1,  outerRingOd: 139.7 },
  { pressureClass: 900, nps: 4,   npsLabel: '4"',   windingId: 115.9, windingOd: 154.1, innerRingId: 103.9, outerRingOd: 203.2 },
  { pressureClass: 900, nps: 6,   npsLabel: '6"',   windingId: 169.9, windingOd: 208.1, innerRingId: 155.7, outerRingOd: 282.6 },
  { pressureClass: 900, nps: 8,   npsLabel: '8"',   windingId: 220.7, windingOd: 258.9, innerRingId: 204.3, outerRingOd: 355.6 },
  { pressureClass: 900, nps: 12,  npsLabel: '12"',  windingId: 325.4, windingOd: 363.6, innerRingId: 306.3, outerRingOd: 488.9 },

  // ---- Class 1500: NPS 1/2" - 12" ---------------------------------------
  { pressureClass: 1500, nps: 0.5, npsLabel: '1/2"', windingId: 22.9,  windingOd: 41.9,  innerRingId: 17.4,  outerRingOd: 60.4 },
  { pressureClass: 1500, nps: 1,   npsLabel: '1"',   windingId: 35.0,  windingOd: 54.0,  innerRingId: 28.2,  outerRingOd: 76.2 },
  { pressureClass: 1500, nps: 2,   npsLabel: '2"',   windingId: 61.9,  windingOd: 93.9,  innerRingId: 54.1,  outerRingOd: 139.7 },
  { pressureClass: 1500, nps: 4,   npsLabel: '4"',   windingId: 115.9, windingOd: 154.1, innerRingId: 103.9, outerRingOd: 206.4 },
  { pressureClass: 1500, nps: 6,   npsLabel: '6"',   windingId: 169.9, windingOd: 208.1, innerRingId: 155.7, outerRingOd: 279.4 },
  { pressureClass: 1500, nps: 8,   npsLabel: '8"',   windingId: 220.7, windingOd: 258.9, innerRingId: 204.3, outerRingOd: 346.1 },
  { pressureClass: 1500, nps: 12,  npsLabel: '12"',  windingId: 325.4, windingOd: 363.6, innerRingId: 306.3, outerRingOd: 511.2 },

  // ---- Class 2500: NPS 1/2" - 8" ----------------------------------------
  { pressureClass: 2500, nps: 0.5, npsLabel: '1/2"', windingId: 22.9,  windingOd: 41.9,  innerRingId: 17.4,  outerRingOd: 66.7 },
  { pressureClass: 2500, nps: 1,   npsLabel: '1"',   windingId: 35.0,  windingOd: 54.0,  innerRingId: 28.2,  outerRingOd: 82.6 },
  { pressureClass: 2500, nps: 2,   npsLabel: '2"',   windingId: 61.9,  windingOd: 93.9,  innerRingId: 54.1,  outerRingOd: 142.8 },
  { pressureClass: 2500, nps: 4,   npsLabel: '4"',   windingId: 115.9, windingOd: 154.1, innerRingId: 103.9, outerRingOd: 231.7 },
  { pressureClass: 2500, nps: 6,   npsLabel: '6"',   windingId: 169.9, windingOd: 208.1, innerRingId: 155.7, outerRingOd: 314.3 },
  { pressureClass: 2500, nps: 8,   npsLabel: '8"',   windingId: 220.7, windingOd: 258.9, innerRingId: 204.3, outerRingOd: 384.2 },
];

/* ================================================================== */
/* Ring joint gaskets (ASME B16.20 RX / BX)                            */
/* ================================================================== */

export interface RingJointRow {
  /** Ring number, e.g. 'RX23' or 'BX156'. */
  ringNo: string;
  series: RingJointSeries;
  /** Pitch diameter P (mm). */
  pitchDiameter: number;
  /** Width of flat on ring A (mm); envelope OD/ID = P +/- A. */
  ringWidth: number;
  /** Ring height H (mm). */
  ringHeight: number;
  /** Typical API 6B / 6BX service note for the size. */
  sizeHint: string;
}

export const RING_JOINT_SHAPES: { id: RingJointShape; name: string; desc: string }[] = [
  { id: 'octagonal', name: 'Octagonal', desc: 'Standard octagonal section; higher sealing stress.' },
  { id: 'oval',      name: 'Oval',      desc: 'Oval section; interchangeable with octagonal for most grooves.' },
];

export const RING_JOINT_ROWS: RingJointRow[] = [
  // ---- RX rings (API 6B, H = 15.9 mm) ------------------------------------
  { ringNo: 'RX20', series: 'RX', pitchDiameter: 55.6,  ringWidth: 8.7,  ringHeight: 15.9, sizeHint: '1/2"-3/4" Class 1500 / API 6B 2000' },
  { ringNo: 'RX21', series: 'RX', pitchDiameter: 66.7,  ringWidth: 9.5,  ringHeight: 15.9, sizeHint: '1" Class 1500' },
  { ringNo: 'RX22', series: 'RX', pitchDiameter: 76.2,  ringWidth: 9.5,  ringHeight: 15.9, sizeHint: '1"-1-1/4" Class 2500' },
  { ringNo: 'RX23', series: 'RX', pitchDiameter: 82.6,  ringWidth: 10.3, ringHeight: 15.9, sizeHint: '1-1/2" Class 1500' },
  { ringNo: 'RX24', series: 'RX', pitchDiameter: 95.3,  ringWidth: 11.1, ringHeight: 15.9, sizeHint: '2" Class 1500' },
  { ringNo: 'RX25', series: 'RX', pitchDiameter: 101.6, ringWidth: 11.1, ringHeight: 15.9, sizeHint: '1-1/2"-2" Class 2500' },
  { ringNo: 'RX26', series: 'RX', pitchDiameter: 114.3, ringWidth: 11.9, ringHeight: 15.9, sizeHint: '2-1/2" Class 1500' },
  { ringNo: 'RX27', series: 'RX', pitchDiameter: 127.0, ringWidth: 11.9, ringHeight: 15.9, sizeHint: '3" Class 1500' },
  { ringNo: 'RX31', series: 'RX', pitchDiameter: 139.7, ringWidth: 11.9, ringHeight: 15.9, sizeHint: '4" Class 900' },
  { ringNo: 'RX35', series: 'RX', pitchDiameter: 203.2, ringWidth: 12.7, ringHeight: 15.9, sizeHint: '6" Class 900' },
  { ringNo: 'RX39', series: 'RX', pitchDiameter: 304.8, ringWidth: 12.7, ringHeight: 15.9, sizeHint: '8" Class 900' },
  { ringNo: 'RX44', series: 'RX', pitchDiameter: 406.4, ringWidth: 14.3, ringHeight: 15.9, sizeHint: '12" Class 900' },
  { ringNo: 'RX49', series: 'RX', pitchDiameter: 500.0, ringWidth: 14.3, ringHeight: 15.9, sizeHint: '16" Class 900' },

  // ---- BX rings (API 6BX, H = 19.1 mm) -----------------------------------
  { ringNo: 'BX150', series: 'BX', pitchDiameter: 76.2,  ringWidth: 9.5,  ringHeight: 19.1, sizeHint: '2-1/16" API 6BX 5000-10000' },
  { ringNo: 'BX151', series: 'BX', pitchDiameter: 85.7,  ringWidth: 9.5,  ringHeight: 19.1, sizeHint: '2-9/16" API 6BX 5000' },
  { ringNo: 'BX152', series: 'BX', pitchDiameter: 101.6, ringWidth: 9.5,  ringHeight: 19.1, sizeHint: '3-1/8" API 6BX 5000' },
  { ringNo: 'BX153', series: 'BX', pitchDiameter: 114.3, ringWidth: 11.1, ringHeight: 19.1, sizeHint: '4-1/16" API 6BX 2000-3000' },
  { ringNo: 'BX154', series: 'BX', pitchDiameter: 127.0, ringWidth: 11.1, ringHeight: 19.1, sizeHint: '2-9/16" API 6BX 10000' },
  { ringNo: 'BX155', series: 'BX', pitchDiameter: 146.1, ringWidth: 11.1, ringHeight: 19.1, sizeHint: '4-1/16" API 6BX 5000' },
  { ringNo: 'BX156', series: 'BX', pitchDiameter: 158.8, ringWidth: 12.7, ringHeight: 19.1, sizeHint: '5-1/8" API 6BX 3000' },
  { ringNo: 'BX157', series: 'BX', pitchDiameter: 184.2, ringWidth: 12.7, ringHeight: 19.1, sizeHint: '4-1/16" API 6BX 10000' },
  { ringNo: 'BX158', series: 'BX', pitchDiameter: 206.4, ringWidth: 12.7, ringHeight: 19.1, sizeHint: '7-1/16" API 6BX 3000' },
  { ringNo: 'BX159', series: 'BX', pitchDiameter: 234.9, ringWidth: 14.3, ringHeight: 19.1, sizeHint: '5-1/8" API 6BX 10000' },
  { ringNo: 'BX160', series: 'BX', pitchDiameter: 260.4, ringWidth: 14.3, ringHeight: 19.1, sizeHint: '9" API 6BX 3000' },
  { ringNo: 'BX169', series: 'BX', pitchDiameter: 489.0, ringWidth: 15.9, ringHeight: 19.1, sizeHint: '16-3/4" API 6BX 2000' },
  { ringNo: 'BX303', series: 'BX', pitchDiameter: 76.2,  ringWidth: 9.5,  ringHeight: 19.1, sizeHint: '2-1/16" API 6BX 2000' },
  { ringNo: 'BX304', series: 'BX', pitchDiameter: 101.6, ringWidth: 11.1, ringHeight: 19.1, sizeHint: '3-1/8" API 6BX 2000' },
  { ringNo: 'BX305', series: 'BX', pitchDiameter: 127.0, ringWidth: 12.7, ringHeight: 19.1, sizeHint: '4-1/16" API 6BX 2000' },
];

/* ================================================================== */
/* Non-metallic cut gaskets (ASME B16.21)                              */
/* ================================================================== */

export interface NonMetallicRow {
  style: NonMetallicStyle;
  pressureClass: number;
  nps: number;
  npsLabel: string;
  innerDiameter: number;
  outerDiameter: number;
  /** Default sheet thickness (mm); 1/16 in unless noted. */
  thickness: number;
}

export const NON_METALLIC_STYLES: { id: NonMetallicStyle; name: string; desc: string }[] = [
  { id: 'FF', name: 'Full-face (FF)', desc: 'Covers the whole flange face across the bolts; bolt holes not deducted from weight.' },
  { id: 'RF', name: 'Ring (RF)',      desc: 'Ring gasket seated on the raised face.' },
];

export const NON_METALLIC_CLASSES: number[] = [150, 300];

export const NON_METALLIC_ROWS: NonMetallicRow[] = [
  // ---- Full-face, Class 150 ---------------------------------------------
  { style: 'FF', pressureClass: 150, nps: 0.5,  npsLabel: '1/2"',   innerDiameter: 15.8,  outerDiameter: 88.4,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 0.75, npsLabel: '3/4"',   innerDiameter: 20.9,  outerDiameter: 98.4,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 1,    npsLabel: '1"',     innerDiameter: 26.6,  outerDiameter: 108.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 1.5,  npsLabel: '1-1/2"', innerDiameter: 40.9,  outerDiameter: 123.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 2,    npsLabel: '2"',     innerDiameter: 52.5,  outerDiameter: 148.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 3,    npsLabel: '3"',     innerDiameter: 77.9,  outerDiameter: 188.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 4,    npsLabel: '4"',     innerDiameter: 102.3, outerDiameter: 228.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 6,    npsLabel: '6"',     innerDiameter: 154.1, outerDiameter: 278.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 8,    npsLabel: '8"',     innerDiameter: 202.7, outerDiameter: 343.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 10,   npsLabel: '10"',    innerDiameter: 254.5, outerDiameter: 403.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 12,   npsLabel: '12"',    innerDiameter: 304.7, outerDiameter: 483.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 14,   npsLabel: '14"',    innerDiameter: 336.5, outerDiameter: 533.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 16,   npsLabel: '16"',    innerDiameter: 387.3, outerDiameter: 593.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 18,   npsLabel: '18"',    innerDiameter: 438.1, outerDiameter: 633.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 20,   npsLabel: '20"',    innerDiameter: 488.9, outerDiameter: 698.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 150, nps: 24,   npsLabel: '24"',    innerDiameter: 590.5, outerDiameter: 813.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },

  // ---- Full-face, Class 300 ---------------------------------------------
  { style: 'FF', pressureClass: 300, nps: 0.5,  npsLabel: '1/2"',   innerDiameter: 15.8,  outerDiameter: 93.4,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 0.75, npsLabel: '3/4"',   innerDiameter: 20.9,  outerDiameter: 113.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 1,    npsLabel: '1"',     innerDiameter: 26.6,  outerDiameter: 123.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 1.5,  npsLabel: '1-1/2"', innerDiameter: 40.9,  outerDiameter: 153.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 2,    npsLabel: '2"',     innerDiameter: 52.5,  outerDiameter: 163.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 3,    npsLabel: '3"',     innerDiameter: 77.9,  outerDiameter: 208.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 4,    npsLabel: '4"',     innerDiameter: 102.3, outerDiameter: 253.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 6,    npsLabel: '6"',     innerDiameter: 154.1, outerDiameter: 318.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 8,    npsLabel: '8"',     innerDiameter: 202.7, outerDiameter: 378.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 10,   npsLabel: '10"',    innerDiameter: 254.5, outerDiameter: 443.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 12,   npsLabel: '12"',    innerDiameter: 304.7, outerDiameter: 518.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 14,   npsLabel: '14"',    innerDiameter: 336.5, outerDiameter: 583.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 16,   npsLabel: '16"',    innerDiameter: 387.3, outerDiameter: 648.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 18,   npsLabel: '18"',    innerDiameter: 438.1, outerDiameter: 708.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 20,   npsLabel: '20"',    innerDiameter: 488.9, outerDiameter: 773.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'FF', pressureClass: 300, nps: 24,   npsLabel: '24"',    innerDiameter: 590.5, outerDiameter: 913.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },

  // ---- Raised-face ring, Class 150 --------------------------------------
  { style: 'RF', pressureClass: 150, nps: 0.5,  npsLabel: '1/2"',   innerDiameter: 22.9,  outerDiameter: 33.3,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 0.75, npsLabel: '3/4"',   innerDiameter: 28.3,  outerDiameter: 41.3,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 1,    npsLabel: '1"',     innerDiameter: 35.0,  outerDiameter: 49.2,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 1.5,  npsLabel: '1-1/2"', innerDiameter: 49.9,  outerDiameter: 71.4,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 2,    npsLabel: '2"',     innerDiameter: 61.9,  outerDiameter: 90.5,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 3,    npsLabel: '3"',     innerDiameter: 90.5,  outerDiameter: 125.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 4,    npsLabel: '4"',     innerDiameter: 115.9, outerDiameter: 155.6, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 6,    npsLabel: '6"',     innerDiameter: 169.9, outerDiameter: 214.3, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 8,    npsLabel: '8"',     innerDiameter: 220.7, outerDiameter: 268.3, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 10,   npsLabel: '10"',    innerDiameter: 274.6, outerDiameter: 322.2, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 150, nps: 12,   npsLabel: '12"',    innerDiameter: 325.4, outerDiameter: 379.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },

  // ---- Raised-face ring, Class 300 --------------------------------------
  { style: 'RF', pressureClass: 300, nps: 0.5,  npsLabel: '1/2"',   innerDiameter: 22.9,  outerDiameter: 33.3,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 0.75, npsLabel: '3/4"',   innerDiameter: 28.3,  outerDiameter: 41.3,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 1,    npsLabel: '1"',     innerDiameter: 35.0,  outerDiameter: 49.2,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 1.5,  npsLabel: '1-1/2"', innerDiameter: 49.9,  outerDiameter: 71.4,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 2,    npsLabel: '2"',     innerDiameter: 61.9,  outerDiameter: 90.5,  thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 3,    npsLabel: '3"',     innerDiameter: 90.5,  outerDiameter: 125.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 4,    npsLabel: '4"',     innerDiameter: 115.9, outerDiameter: 155.6, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 6,    npsLabel: '6"',     innerDiameter: 169.9, outerDiameter: 214.3, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 8,    npsLabel: '8"',     innerDiameter: 220.7, outerDiameter: 268.3, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 10,   npsLabel: '10"',    innerDiameter: 274.6, outerDiameter: 322.2, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
  { style: 'RF', pressureClass: 300, nps: 12,   npsLabel: '12"',    innerDiameter: 325.4, outerDiameter: 379.4, thickness: NON_METALLIC_DEFAULT_THICKNESS_MM },
];

/* ================================================================== */
/* Materials                                                           */
/* ================================================================== */

export interface GasketMaterial {
  id: string;
  name: string;
  standard: string;
  /** kg/m³ */
  density: number;
  /** Gasket families this material can be used for. */
  families: GasketFamily[];
}

export const GASKET_MATERIALS: GasketMaterial[] = [
  { id: 'cs',     name: 'Carbon steel / soft iron',        standard: 'ASTM A105 / soft iron (ring joint)', density: 7850, families: ['spiral-wound', 'ring-joint'] },
  { id: 'ss304',  name: 'Stainless steel 304',             standard: 'ASTM A240 304',                     density: 8000, families: ['spiral-wound', 'ring-joint'] },
  { id: 'ss316',  name: 'Stainless steel 316 / 316L',      standard: 'ASTM A240 316L',                    density: 7980, families: ['spiral-wound', 'ring-joint'] },
  { id: 'ss321',  name: 'Stainless steel 321',             standard: 'ASTM A240 321 (winding wire)',      density: 7900, families: ['spiral-wound'] },
  { id: 'ss410',  name: 'Stainless steel 410',             standard: 'ASTM A240 410',                     density: 7700, families: ['ring-joint'] },
  { id: 'f5',     name: 'Alloy steel F5 (5Cr)',            standard: 'ASTM A182 F5',                      density: 7800, families: ['ring-joint'] },
  { id: 'f11',    name: 'Alloy steel F11 (1¼Cr)',          standard: 'ASTM A182 F11',                     density: 7820, families: ['ring-joint'] },
  { id: 'inc825', name: 'Inconel 825',                     standard: 'ASTM B424 N08825',                  density: 8140, families: ['spiral-wound', 'ring-joint'] },
  { id: 'ptfe',   name: 'PTFE (virgin)',                   standard: 'ASTM D4894 / B16.21',               density: 2200, families: ['non-metallic'] },
  { id: 'graphite', name: 'Flexible graphite sheet',       standard: 'B16.21 laminated sheet',            density: 1700, families: ['non-metallic'] },
  { id: 'fibre',  name: 'Compressed non-asbestos fibre',   standard: 'B16.21 CNAF sheet',                 density: 1900, families: ['non-metallic'] },
  { id: 'rubber', name: 'EPDM rubber',                     standard: 'ASTM D2000',                        density: 1300, families: ['non-metallic'] },
];

/* ================================================================== */
/* Lookups                                                             */
/* ================================================================== */

export function getSpiralWoundRow(pressureClass: number, nps: number): SpiralWoundRow | null {
  return (
    SPIRAL_WOUND_ROWS.find((row) => row.pressureClass === pressureClass && row.nps === nps) ?? null
  );
}

export function getRingJointRow(ringNo: string): RingJointRow | null {
  const key = String(ringNo ?? '').trim().toUpperCase().replace(/[\s-]/g, '');
  if (key === '') return null;
  return RING_JOINT_ROWS.find((row) => row.ringNo === key) ?? null;
}

export function getNonMetallicRow(
  style: NonMetallicStyle,
  pressureClass: number,
  nps: number
): NonMetallicRow | null {
  return (
    NON_METALLIC_ROWS.find(
      (row) => row.style === style && row.pressureClass === pressureClass && row.nps === nps
    ) ?? null
  );
}
