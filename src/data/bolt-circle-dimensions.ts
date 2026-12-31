/**
 * ASME B16.5 bolt circle dimensional data (PCD) per NPS and pressure class.
 *
 * Primary source: ASME B16.5-2020, "Pipe Flanges and Flanged Fittings".
 * The bolt circle diameter appears in the dimension tables:
 *   - Table 8  — Class 150 flanges (dimension column "Bolt Circle Diameter")
 *   - Table 9  — Class 300
 *   - Table 10 — Class 600
 *   - Table 12 — Class 900
 *   - Table 14 — Class 1500
 *   - Table 17 — Class 2500
 *
 * Decoded vs derived values:
 *   - `bcdIn` (bolt circle diameter, inches) is a DECODED value. The standard
 *     publishes the dimension tables in both inch and metric units; the metric
 *     values are exact inch × 25.4 conversions. The inch values below are the
 *     exact 1/25.4 decode of the metric BCD columns already stored in
 *     src/data/flange-dimensions.ts (CLASS_DATA[*].bcd, ASME B16.5-2020
 *     Tables 8/9/10/12/14/17), rounded to 4 decimals (1/10000 in ≈ 0.25 µm).
 *   - `boltCount` is a DECODED value: the leading integer of the
 *     "number × hole diameter" entry in the same tables (e.g. "8 × 22.2" → 8).
 *   - Nothing in this file is interpolated or invented; entries the standard
 *     does not define (NPS 3-1/2 in Class 900/1500; NPS 14+ in Class 2500) are
 *     absent rather than zero.
 *
 * Units: bolt circle diameter is in INCHES per this file's contract
 * ("BCD in inches per ASME B16.5"). Millimetre access goes through
 * src/lib/bolt-circle-calculations.ts (× 25.4, exact).
 */

export interface BoltCircleEntry {
  /** Nominal pipe size (NPS), in inches */
  nps: number;
  /** Bolt circle diameter (PCD) in inches — decoded from ASME B16.5-2020 */
  bcdIn: number;
  /** Number of bolt holes — decoded from the "n × dia" table entry */
  boltCount: number;
}

export interface ClassBoltCircleData {
  /** Pressure class rating, e.g. 150 */
  cls: number;
  /** ASME B16.5-2020 table that is the primary source of the BCD column */
  sourceTable: string;
  /** Entries in ascending NPS order; sizes the standard does not define are omitted */
  entries: BoltCircleEntry[];
}

const IN_PER_MM = 1 / 25.4;

/** Decode the metric BCD column (mm) to inches, rounded to 4 decimals. */
function bcdInFromMm(bcdMm: number): number {
  return Math.round(bcdMm * IN_PER_MM * 10000) / 10000;
}

export const BOLT_CIRCLE_DATA: ClassBoltCircleData[] = [
  {
    cls: 150,
    sourceTable: 'ASME B16.5-2020 Table 8 (Class 150), Bolt Circle Diameter column',
    entries: [
      { nps: 0.5,  bcdIn: bcdInFromMm(60.3),   boltCount: 4 },
      { nps: 0.75, bcdIn: bcdInFromMm(69.9),   boltCount: 4 },
      { nps: 1,    bcdIn: bcdInFromMm(79.4),   boltCount: 4 },
      { nps: 1.25, bcdIn: bcdInFromMm(88.9),   boltCount: 4 },
      { nps: 1.5,  bcdIn: bcdInFromMm(98.4),   boltCount: 4 },
      { nps: 2,    bcdIn: bcdInFromMm(120.7),  boltCount: 4 },
      { nps: 2.5,  bcdIn: bcdInFromMm(139.7),  boltCount: 4 },
      { nps: 3,    bcdIn: bcdInFromMm(152.4),  boltCount: 4 },
      { nps: 3.5,  bcdIn: bcdInFromMm(177.8),  boltCount: 8 },
      { nps: 4,    bcdIn: bcdInFromMm(190.5),  boltCount: 8 },
      { nps: 5,    bcdIn: bcdInFromMm(215.9),  boltCount: 8 },
      { nps: 6,    bcdIn: bcdInFromMm(241.3),  boltCount: 8 },
      { nps: 8,    bcdIn: bcdInFromMm(298.5),  boltCount: 8 },
      { nps: 10,   bcdIn: bcdInFromMm(362.0),  boltCount: 12 },
      { nps: 12,   bcdIn: bcdInFromMm(431.8),  boltCount: 12 },
      { nps: 14,   bcdIn: bcdInFromMm(476.3),  boltCount: 12 },
      { nps: 16,   bcdIn: bcdInFromMm(539.8),  boltCount: 16 },
      { nps: 18,   bcdIn: bcdInFromMm(577.9),  boltCount: 16 },
      { nps: 20,   bcdIn: bcdInFromMm(635.0),  boltCount: 20 },
      { nps: 22,   bcdIn: bcdInFromMm(692.2),  boltCount: 20 },
      { nps: 24,   bcdIn: bcdInFromMm(749.3),  boltCount: 20 },
    ],
  },
  {
    cls: 300,
    sourceTable: 'ASME B16.5-2020 Table 9 (Class 300), Bolt Circle Diameter column',
    entries: [
      { nps: 0.5,  bcdIn: bcdInFromMm(66.7),   boltCount: 4 },
      { nps: 0.75, bcdIn: bcdInFromMm(82.6),   boltCount: 4 },
      { nps: 1,    bcdIn: bcdInFromMm(88.9),   boltCount: 4 },
      { nps: 1.25, bcdIn: bcdInFromMm(98.4),   boltCount: 4 },
      { nps: 1.5,  bcdIn: bcdInFromMm(114.3),  boltCount: 4 },
      { nps: 2,    bcdIn: bcdInFromMm(127.0),  boltCount: 8 },
      { nps: 2.5,  bcdIn: bcdInFromMm(149.2),  boltCount: 8 },
      { nps: 3,    bcdIn: bcdInFromMm(168.3),  boltCount: 8 },
      { nps: 3.5,  bcdIn: bcdInFromMm(184.2),  boltCount: 8 },
      { nps: 4,    bcdIn: bcdInFromMm(200.0),  boltCount: 8 },
      { nps: 5,    bcdIn: bcdInFromMm(235.0),  boltCount: 8 },
      { nps: 6,    bcdIn: bcdInFromMm(269.9),  boltCount: 12 },
      { nps: 8,    bcdIn: bcdInFromMm(330.2),  boltCount: 12 },
      { nps: 10,   bcdIn: bcdInFromMm(387.4),  boltCount: 16 },
      { nps: 12,   bcdIn: bcdInFromMm(450.8),  boltCount: 16 },
      { nps: 14,   bcdIn: bcdInFromMm(514.4),  boltCount: 20 },
      { nps: 16,   bcdIn: bcdInFromMm(571.5),  boltCount: 20 },
      { nps: 18,   bcdIn: bcdInFromMm(628.6),  boltCount: 24 },
      { nps: 20,   bcdIn: bcdInFromMm(685.8),  boltCount: 24 },
      { nps: 22,   bcdIn: bcdInFromMm(749.3),  boltCount: 24 },
      { nps: 24,   bcdIn: bcdInFromMm(812.8),  boltCount: 24 },
    ],
  },
  {
    cls: 600,
    sourceTable: 'ASME B16.5-2020 Table 10 (Class 600), Bolt Circle Diameter column',
    entries: [
      { nps: 0.5,  bcdIn: bcdInFromMm(66.7),   boltCount: 4 },
      { nps: 0.75, bcdIn: bcdInFromMm(82.6),   boltCount: 4 },
      { nps: 1,    bcdIn: bcdInFromMm(88.9),   boltCount: 4 },
      { nps: 1.25, bcdIn: bcdInFromMm(98.4),   boltCount: 4 },
      { nps: 1.5,  bcdIn: bcdInFromMm(114.3),  boltCount: 4 },
      { nps: 2,    bcdIn: bcdInFromMm(127.0),  boltCount: 8 },
      { nps: 2.5,  bcdIn: bcdInFromMm(149.2),  boltCount: 8 },
      { nps: 3,    bcdIn: bcdInFromMm(168.3),  boltCount: 8 },
      { nps: 3.5,  bcdIn: bcdInFromMm(184.2),  boltCount: 8 },
      { nps: 4,    bcdIn: bcdInFromMm(215.9),  boltCount: 8 },
      { nps: 5,    bcdIn: bcdInFromMm(266.7),  boltCount: 8 },
      { nps: 6,    bcdIn: bcdInFromMm(292.1),  boltCount: 12 },
      { nps: 8,    bcdIn: bcdInFromMm(349.2),  boltCount: 12 },
      { nps: 10,   bcdIn: bcdInFromMm(431.8),  boltCount: 16 },
      { nps: 12,   bcdIn: bcdInFromMm(489.0),  boltCount: 20 },
      { nps: 14,   bcdIn: bcdInFromMm(527.0),  boltCount: 20 },
      { nps: 16,   bcdIn: bcdInFromMm(603.2),  boltCount: 20 },
      { nps: 18,   bcdIn: bcdInFromMm(654.0),  boltCount: 20 },
      { nps: 20,   bcdIn: bcdInFromMm(723.9),  boltCount: 24 },
      { nps: 22,   bcdIn: bcdInFromMm(784.2),  boltCount: 24 },
      { nps: 24,   bcdIn: bcdInFromMm(838.2),  boltCount: 24 },
    ],
  },
  {
    cls: 900,
    sourceTable: 'ASME B16.5-2020 Table 12 (Class 900), Bolt Circle Diameter column',
    entries: [
      // NPS 3-1/2 is not defined in Class 900 (no entry).
      { nps: 0.5,  bcdIn: bcdInFromMm(82.6),   boltCount: 4 },
      { nps: 0.75, bcdIn: bcdInFromMm(88.9),   boltCount: 4 },
      { nps: 1,    bcdIn: bcdInFromMm(101.6),  boltCount: 4 },
      { nps: 1.25, bcdIn: bcdInFromMm(111.1),  boltCount: 4 },
      { nps: 1.5,  bcdIn: bcdInFromMm(123.8),  boltCount: 4 },
      { nps: 2,    bcdIn: bcdInFromMm(165.1),  boltCount: 8 },
      { nps: 2.5,  bcdIn: bcdInFromMm(190.5),  boltCount: 8 },
      { nps: 3,    bcdIn: bcdInFromMm(190.5),  boltCount: 8 },
      { nps: 4,    bcdIn: bcdInFromMm(235.0),  boltCount: 8 },
      { nps: 5,    bcdIn: bcdInFromMm(279.4),  boltCount: 8 },
      { nps: 6,    bcdIn: bcdInFromMm(317.5),  boltCount: 8 },
      { nps: 8,    bcdIn: bcdInFromMm(393.7),  boltCount: 12 },
      { nps: 10,   bcdIn: bcdInFromMm(469.9),  boltCount: 16 },
      { nps: 12,   bcdIn: bcdInFromMm(533.4),  boltCount: 20 },
      { nps: 14,   bcdIn: bcdInFromMm(558.8),  boltCount: 20 },
      { nps: 16,   bcdIn: bcdInFromMm(616.0),  boltCount: 20 },
      { nps: 18,   bcdIn: bcdInFromMm(685.8),  boltCount: 20 },
      { nps: 20,   bcdIn: bcdInFromMm(749.3),  boltCount: 20 },
      { nps: 22,   bcdIn: bcdInFromMm(806.5),  boltCount: 20 },
      { nps: 24,   bcdIn: bcdInFromMm(901.7),  boltCount: 20 },
    ],
  },
  {
    cls: 1500,
    sourceTable: 'ASME B16.5-2020 Table 14 (Class 1500), Bolt Circle Diameter column',
    entries: [
      // NPS 3-1/2 is not defined in Class 1500 (no entry).
      { nps: 0.5,  bcdIn: bcdInFromMm(82.6),   boltCount: 4 },
      { nps: 0.75, bcdIn: bcdInFromMm(88.9),   boltCount: 4 },
      { nps: 1,    bcdIn: bcdInFromMm(101.6),  boltCount: 4 },
      { nps: 1.25, bcdIn: bcdInFromMm(111.1),  boltCount: 4 },
      { nps: 1.5,  bcdIn: bcdInFromMm(123.8),  boltCount: 4 },
      { nps: 2,    bcdIn: bcdInFromMm(165.1),  boltCount: 8 },
      { nps: 2.5,  bcdIn: bcdInFromMm(190.5),  boltCount: 8 },
      { nps: 3,    bcdIn: bcdInFromMm(203.2),  boltCount: 8 },
      { nps: 4,    bcdIn: bcdInFromMm(241.3),  boltCount: 8 },
      { nps: 5,    bcdIn: bcdInFromMm(292.1),  boltCount: 8 },
      { nps: 6,    bcdIn: bcdInFromMm(317.5),  boltCount: 12 },
      { nps: 8,    bcdIn: bcdInFromMm(393.7),  boltCount: 12 },
      { nps: 10,   bcdIn: bcdInFromMm(482.6),  boltCount: 12 },
      { nps: 12,   bcdIn: bcdInFromMm(571.5),  boltCount: 16 },
      { nps: 14,   bcdIn: bcdInFromMm(635.0),  boltCount: 16 },
      { nps: 16,   bcdIn: bcdInFromMm(704.8),  boltCount: 16 },
      { nps: 18,   bcdIn: bcdInFromMm(774.7),  boltCount: 16 },
      { nps: 20,   bcdIn: bcdInFromMm(831.8),  boltCount: 16 },
      { nps: 22,   bcdIn: bcdInFromMm(898.5),  boltCount: 16 },
      { nps: 24,   bcdIn: bcdInFromMm(990.6),  boltCount: 16 },
    ],
  },
  {
    cls: 2500,
    sourceTable: 'ASME B16.5-2020 Table 17 (Class 2500), Bolt Circle Diameter column',
    entries: [
      // Class 2500 covers NPS 1/2–12 only; NPS 3-1/2 and NPS 14+ are not defined (no entries).
      { nps: 0.5,  bcdIn: bcdInFromMm(88.9),   boltCount: 4 },
      { nps: 0.75, bcdIn: bcdInFromMm(95.3),   boltCount: 4 },
      { nps: 1,    bcdIn: bcdInFromMm(108.0),  boltCount: 4 },
      { nps: 1.25, bcdIn: bcdInFromMm(130.2),  boltCount: 4 },
      { nps: 1.5,  bcdIn: bcdInFromMm(146.1),  boltCount: 4 },
      { nps: 2,    bcdIn: bcdInFromMm(171.4),  boltCount: 8 },
      { nps: 2.5,  bcdIn: bcdInFromMm(196.8),  boltCount: 8 },
      { nps: 3,    bcdIn: bcdInFromMm(228.6),  boltCount: 8 },
      { nps: 4,    bcdIn: bcdInFromMm(273.0),  boltCount: 8 },
      { nps: 5,    bcdIn: bcdInFromMm(323.8),  boltCount: 8 },
      { nps: 6,    bcdIn: bcdInFromMm(368.3),  boltCount: 8 },
      { nps: 8,    bcdIn: bcdInFromMm(438.2),  boltCount: 12 },
      { nps: 10,   bcdIn: bcdInFromMm(539.8),  boltCount: 12 },
      { nps: 12,   bcdIn: bcdInFromMm(619.1),  boltCount: 12 },
    ],
  },
];

/** Pressure classes for which bolt circle data exists, ascending. */
export const BOLT_CIRCLE_CLASSES: number[] = BOLT_CIRCLE_DATA.map((d) => d.cls);
