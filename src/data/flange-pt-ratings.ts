/**
 * ASME B16.5 pressure–temperature ratings (Table 2) for flange material groups
 * 1.1, 1.2, 1.3, 1.4, 2.1, 2.2 and 2.3.
 *
 * Scope and units
 * ---------------
 *  - ASME B16.5 only. Large-diameter B16.47 flanges (NPS 26–60) use a separate
 *    material-group numbering and separate rating tables and are deliberately
 *    NOT represented in this dataset.
 *  - Pressures are the maximum allowable working pressure of the flange itself,
 *    stored in psi gauge as published, and converted to bar on read via
 *    PSI_TO_BAR (1 psi = 0.06894757 bar).
 *  - Temperature nodes are the published B16.5 nodes in °F; the °C column is the
 *    rounded metric equivalent used across this site (−29 … 538 °C).
 *  - Ratings that fall between two nodes are NOT interpolated here — the rating
 *    engine steps up to the next-higher node, which is conservative because
 *    allowable pressure falls as temperature rises.
 *
 * The tabulated values are a selection aid. The governing rating also depends on
 * gasket, bolting and the code edition in force — confirm the final rating
 * against the current ASME B16.5 before purchase or design use.
 */

export const RATING_STANDARD = 'ASME B16.5';
export const RATING_EDITION = 'ASME B16.5 Table 2';
export const RATING_SCOPE =
  'NPS 1/2 – 24, Class 150 – 2500, ASME B16.5 only — B16.47 large-diameter flanges (NPS 26 – 60) are not covered.';

/** Pressure classes covered by B16.5, ascending. */
export const FLANGE_CLASSES = [150, 300, 600, 900, 1500, 2500] as const;
export type FlangeClass = (typeof FLANGE_CLASSES)[number];

/** psi → bar */
export const PSI_TO_BAR = 0.06894757;
/** bar → psi */
export const BAR_TO_PSI = 14.5037738;

/** Allowable pressure, psi gauge, ordered as FLANGE_CLASSES (150, 300, 600, 900, 1500, 2500). */
export type ClassPsiTuple = [number, number, number, number, number, number];

export interface PtRatingRow {
  /** Rating node, °C (rounded from the published °F node) */
  tempC: number;
  /** Rating node, °F as published in ASME B16.5 Table 2 */
  tempF: number;
  /** Maximum allowable pressure, psi gauge, in FLANGE_CLASSES order */
  psi: ClassPsiTuple;
}

export interface PtMaterialGroup {
  /** B16.5 material group number, e.g. "1.1", "2.2" */
  id: string;
  /** Short label for <select> lists */
  label: string;
  /** One-line description of the metallurgical family */
  description: string;
  /** Representative ASTM product specifications in this group (may be empty) */
  materials: string[];
  /** Lowest tabulated temperature, °C */
  minTempC: number;
  /** Highest tabulated temperature, °C — above this the data is out of range */
  maxTempC: number;
  /** Rating nodes, ascending by temperature */
  rows: PtRatingRow[];
}

/** Fills min/max temperature from the row list so the table cannot drift. */
function defineGroup(config: Omit<PtMaterialGroup, 'minTempC' | 'maxTempC'>): PtMaterialGroup {
  const rows = config.rows;
  return {
    ...config,
    minTempC: rows[0].tempC,
    maxTempC: rows[rows.length - 1].tempC,
  };
}

export const MATERIAL_GROUPS: PtMaterialGroup[] = [
  defineGroup({
    id: '1.1',
    label: 'Group 1.1 — Carbon steel (A105 / WCB)',
    description: 'Carbon steel: the default group for A105 and WCB flanges.',
    materials: ['A105', 'A216 WCB', 'A350 LF2', 'A515 Gr.70', 'A516 Gr.70'],
    rows: [
      { tempC: -29, tempF: -20,  psi: [285, 740, 1480, 2220, 3705, 6170] },
      { tempC: 38,  tempF: 100,  psi: [285, 740, 1480, 2220, 3705, 6170] },
      { tempC: 93,  tempF: 200,  psi: [260, 680, 1360, 2040, 3405, 5675] },
      { tempC: 149, tempF: 300,  psi: [230, 655, 1310, 1970, 3280, 5470] },
      { tempC: 204, tempF: 400,  psi: [200, 635, 1270, 1905, 3170, 5285] },
      { tempC: 260, tempF: 500,  psi: [170, 600, 1200, 1810, 3010, 5020] },
      { tempC: 316, tempF: 600,  psi: [140, 550, 1100, 1655, 2755, 4590] },
      { tempC: 343, tempF: 650,  psi: [125, 535, 1075, 1610, 2685, 4470] },
      { tempC: 371, tempF: 700,  psi: [110, 535, 1065, 1600, 2665, 4440] },
      { tempC: 399, tempF: 750,  psi: [95, 510, 1015, 1520, 2540, 4230] },
      { tempC: 427, tempF: 800,  psi: [80, 485, 965, 1445, 2410, 4010] },
      { tempC: 454, tempF: 850,  psi: [65, 450, 900, 1345, 2245, 3745] },
      { tempC: 482, tempF: 900,  psi: [50, 385, 770, 1155, 1925, 3210] },
      { tempC: 510, tempF: 950,  psi: [35, 325, 650, 975, 1625, 2710] },
      { tempC: 538, tempF: 1000, psi: [20, 215, 430, 645, 1075, 1795] },
    ],
  }),
  defineGroup({
    id: '1.2',
    label: 'Group 1.2 — Carbon steel',
    description: 'Carbon steel, higher-strength grades (group membership: see ASME B16.5 Table 1).',
    // Grade list not enumerated here — ratings only.
    materials: [],
    rows: [
      { tempC: -29, tempF: -20,  psi: [285, 740, 1480, 2220, 3705, 6170] },
      { tempC: 38,  tempF: 100,  psi: [285, 740, 1480, 2220, 3705, 6170] },
      { tempC: 93,  tempF: 200,  psi: [260, 680, 1360, 2040, 3405, 5675] },
      { tempC: 149, tempF: 300,  psi: [230, 655, 1310, 1970, 3280, 5470] },
      { tempC: 204, tempF: 400,  psi: [200, 635, 1270, 1905, 3170, 5285] },
      { tempC: 260, tempF: 500,  psi: [170, 600, 1200, 1810, 3010, 5020] },
      { tempC: 316, tempF: 600,  psi: [140, 550, 1100, 1655, 2755, 4590] },
      { tempC: 343, tempF: 650,  psi: [125, 535, 1070, 1605, 2675, 4455] },
      { tempC: 371, tempF: 700,  psi: [110, 530, 1060, 1590, 2650, 4415] },
      { tempC: 399, tempF: 750,  psi: [95, 505, 1010, 1515, 2525, 4210] },
      { tempC: 427, tempF: 800,  psi: [80, 470, 940, 1410, 2350, 3915] },
      { tempC: 454, tempF: 850,  psi: [65, 430, 860, 1290, 2150, 3585] },
      { tempC: 482, tempF: 900,  psi: [50, 360, 720, 1080, 1800, 3000] },
      { tempC: 510, tempF: 950,  psi: [35, 295, 590, 885, 1475, 2460] },
      { tempC: 538, tempF: 1000, psi: [20, 190, 380, 570, 950, 1585] },
    ],
  }),
  defineGroup({
    id: '1.3',
    label: 'Group 1.3 — Carbon steel',
    description: 'Carbon steel, lower-strength grades (group membership: see ASME B16.5 Table 1).',
    materials: [],
    rows: [
      { tempC: -29, tempF: -20,  psi: [265, 690, 1375, 2060, 3440, 5730] },
      { tempC: 38,  tempF: 100,  psi: [265, 690, 1375, 2060, 3440, 5730] },
      { tempC: 93,  tempF: 200,  psi: [240, 630, 1265, 1900, 3165, 5275] },
      { tempC: 149, tempF: 300,  psi: [215, 605, 1210, 1815, 3025, 5045] },
      { tempC: 204, tempF: 400,  psi: [185, 585, 1170, 1755, 2925, 4875] },
      { tempC: 260, tempF: 500,  psi: [155, 555, 1110, 1665, 2775, 4625] },
      { tempC: 316, tempF: 600,  psi: [125, 495, 990, 1485, 2475, 4125] },
      { tempC: 343, tempF: 650,  psi: [110, 470, 940, 1410, 2350, 3915] },
      { tempC: 371, tempF: 700,  psi: [95, 445, 890, 1335, 2225, 3710] },
      { tempC: 399, tempF: 750,  psi: [80, 405, 810, 1215, 2025, 3375] },
      { tempC: 427, tempF: 800,  psi: [65, 360, 720, 1080, 1800, 3000] },
      { tempC: 454, tempF: 850,  psi: [50, 305, 610, 915, 1525, 2540] },
      { tempC: 482, tempF: 900,  psi: [35, 250, 500, 750, 1250, 2085] },
      { tempC: 510, tempF: 950,  psi: [20, 190, 380, 570, 950, 1585] },
      { tempC: 538, tempF: 1000, psi: [10, 130, 260, 390, 650, 1085] },
    ],
  }),
  defineGroup({
    id: '1.4',
    label: 'Group 1.4 — Carbon steel (low temperature)',
    description: 'Carbon steel, low-temperature / impact-tested grades (group membership: see ASME B16.5 Table 1).',
    materials: [],
    rows: [
      { tempC: -29, tempF: -20, psi: [275, 715, 1430, 2145, 3580, 5965] },
      { tempC: 38,  tempF: 100, psi: [275, 715, 1430, 2145, 3580, 5965] },
      { tempC: 93,  tempF: 200, psi: [250, 655, 1310, 1965, 3275, 5460] },
      { tempC: 149, tempF: 300, psi: [220, 625, 1250, 1875, 3125, 5210] },
      { tempC: 204, tempF: 400, psi: [190, 595, 1190, 1785, 2975, 4960] },
      { tempC: 260, tempF: 500, psi: [160, 565, 1130, 1695, 2825, 4710] },
      { tempC: 316, tempF: 600, psi: [130, 505, 1010, 1515, 2525, 4210] },
      { tempC: 343, tempF: 650, psi: [115, 475, 950, 1425, 2375, 3960] },
    ],
  }),
  defineGroup({
    id: '2.1',
    label: 'Group 2.1 — Stainless 304 / 304L',
    description: 'Austenitic stainless steel 18Cr-8Ni (304 / 304L / 304H).',
    materials: ['A182 F304', 'A182 F304L', 'A182 F304H', 'A240 304'],
    rows: [
      { tempC: -29, tempF: -20,  psi: [275, 720, 1440, 2160, 3600, 6000] },
      { tempC: 38,  tempF: 100,  psi: [275, 720, 1440, 2160, 3600, 6000] },
      { tempC: 93,  tempF: 200,  psi: [235, 620, 1240, 1860, 3100, 5165] },
      { tempC: 149, tempF: 300,  psi: [205, 560, 1120, 1680, 2800, 4665] },
      { tempC: 204, tempF: 400,  psi: [180, 515, 1030, 1545, 2575, 4290] },
      { tempC: 260, tempF: 500,  psi: [170, 480, 965, 1445, 2410, 4015] },
      { tempC: 316, tempF: 600,  psi: [140, 450, 900, 1350, 2250, 3750] },
      { tempC: 343, tempF: 650,  psi: [125, 440, 880, 1320, 2200, 3665] },
      { tempC: 371, tempF: 700,  psi: [110, 430, 860, 1290, 2150, 3585] },
      { tempC: 399, tempF: 750,  psi: [95, 415, 830, 1245, 2075, 3460] },
      { tempC: 427, tempF: 800,  psi: [80, 405, 810, 1215, 2025, 3375] },
      { tempC: 454, tempF: 850,  psi: [65, 395, 790, 1185, 1975, 3290] },
      { tempC: 482, tempF: 900,  psi: [50, 380, 760, 1140, 1900, 3165] },
      { tempC: 510, tempF: 950,  psi: [35, 370, 740, 1110, 1850, 3085] },
      { tempC: 538, tempF: 1000, psi: [20, 355, 710, 1065, 1775, 2960] },
    ],
  }),
  defineGroup({
    id: '2.2',
    label: 'Group 2.2 — Stainless 316 / 316L',
    description: 'Austenitic stainless steel 18Cr-12Ni-2Mo (316 / 316L / 316H).',
    materials: ['A182 F316', 'A182 F316L', 'A182 F316H', 'A240 316'],
    rows: [
      { tempC: -29, tempF: -20,  psi: [275, 720, 1440, 2160, 3600, 6000] },
      { tempC: 38,  tempF: 100,  psi: [275, 720, 1440, 2160, 3600, 6000] },
      { tempC: 93,  tempF: 200,  psi: [235, 620, 1240, 1860, 3100, 5165] },
      { tempC: 149, tempF: 300,  psi: [215, 580, 1160, 1740, 2900, 4830] },
      { tempC: 204, tempF: 400,  psi: [195, 560, 1120, 1680, 2800, 4665] },
      { tempC: 260, tempF: 500,  psi: [170, 525, 1050, 1575, 2625, 4375] },
      { tempC: 316, tempF: 600,  psi: [140, 495, 990, 1485, 2475, 4125] },
      { tempC: 343, tempF: 650,  psi: [125, 480, 960, 1440, 2400, 4000] },
      { tempC: 371, tempF: 700,  psi: [110, 470, 940, 1410, 2350, 3915] },
      { tempC: 399, tempF: 750,  psi: [95, 460, 920, 1380, 2300, 3830] },
      { tempC: 427, tempF: 800,  psi: [80, 440, 880, 1320, 2200, 3665] },
      { tempC: 454, tempF: 850,  psi: [65, 425, 850, 1275, 2125, 3540] },
      { tempC: 482, tempF: 900,  psi: [50, 410, 820, 1230, 2050, 3415] },
      { tempC: 510, tempF: 950,  psi: [35, 400, 800, 1200, 2000, 3335] },
      { tempC: 538, tempF: 1000, psi: [20, 390, 780, 1170, 1950, 3250] },
    ],
  }),
  defineGroup({
    id: '2.3',
    label: 'Group 2.3 — Stainless 321 / 347',
    description: 'Austenitic stainless steel, titanium / niobium stabilised (321 / 347).',
    materials: ['A182 F321', 'A182 F321H', 'A182 F347', 'A182 F347H'],
    rows: [
      { tempC: -29, tempF: -20,  psi: [275, 720, 1440, 2160, 3600, 6000] },
      { tempC: 38,  tempF: 100,  psi: [275, 720, 1440, 2160, 3600, 6000] },
      { tempC: 93,  tempF: 200,  psi: [235, 620, 1240, 1860, 3100, 5165] },
      { tempC: 149, tempF: 300,  psi: [215, 580, 1160, 1740, 2900, 4830] },
      { tempC: 204, tempF: 400,  psi: [200, 570, 1140, 1710, 2850, 4750] },
      { tempC: 260, tempF: 500,  psi: [180, 550, 1100, 1650, 2750, 4585] },
      { tempC: 316, tempF: 600,  psi: [155, 525, 1050, 1575, 2625, 4375] },
      { tempC: 343, tempF: 650,  psi: [140, 510, 1020, 1530, 2550, 4250] },
      { tempC: 371, tempF: 700,  psi: [125, 500, 1000, 1500, 2500, 4165] },
      { tempC: 399, tempF: 750,  psi: [110, 490, 980, 1470, 2450, 4085] },
      { tempC: 427, tempF: 800,  psi: [95, 480, 960, 1440, 2400, 4000] },
      { tempC: 454, tempF: 850,  psi: [80, 470, 940, 1410, 2350, 3915] },
      { tempC: 482, tempF: 900,  psi: [65, 455, 910, 1365, 2275, 3790] },
      { tempC: 510, tempF: 950,  psi: [50, 445, 890, 1335, 2225, 3710] },
      { tempC: 538, tempF: 1000, psi: [35, 435, 870, 1305, 2175, 3625] },
    ],
  }),
];

/** Group ids in display order. */
export const MATERIAL_GROUP_IDS: string[] = MATERIAL_GROUPS.map((g) => g.id);

/** Look up a material group by B16.5 group number (e.g. "1.1", "2.2"). */
export function getMaterialGroup(id: string): PtMaterialGroup | undefined {
  if (typeof id !== 'string') return undefined;
  const key = id.trim().toLowerCase();
  return MATERIAL_GROUPS.find((group) => group.id === key);
}
