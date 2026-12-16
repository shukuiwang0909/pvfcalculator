/**
 * ASME B16.5 batch shipping-weight estimator (pure, side-effect free).
 *
 * Turns the single-flange reference weight from src/data/flange-b165.json into
 * a freight estimate for a shipment of N flanges:
 *
 *   piece weight -> batch weight -> crated weight
 *   piece envelope -> stacked and crated volume -> chargeable weight
 *
 * Every assumption between those steps is an exported, documented constant so
 * the calculator page and the check scripts can print the exact maths used.
 *
 * Scope: shipping/freight estimation only. Pricing, quoting and the existing
 * single-piece engine (src/lib/flange-calculations.ts) are untouched, and the
 * source dataset (src/data/flange-b165.json) is read, never written.
 */

import flangeData from '../data/flange-b165.json';

/* ================================================================== */
/* Public types                                                        */
/* ================================================================== */

export type ShippingFlangeType = 'WN' | 'SO' | 'BL' | 'SW' | 'THD' | 'LJ';
export type WeightUnit = 'kg' | 'lb';
export type VolumeUnit = 'cm3' | 'in3';

export interface ShippingFlangeTypeInfo {
  id: ShippingFlangeType;
  name: string;
  weightFactor: number;
  note: string;
}

export interface ShippingAssumptions {
  /** Piece-weight multiplier applied to the WN reference column. */
  typeWeightFactor: number;
  /** Crated weight = batch weight x this factor. */
  packagingWeightFactor: number;
  /** Stacked piece envelopes occupy this share of their individual volumes. */
  stackingVolumeFactor: number;
  /** Crates, pallets and dunnage add this much void around the stack. */
  crateVoidFactor: number;
  /** Air-freight dimensional divisor: cm3 of volume per chargeable kg. */
  airVolumetricDivisorCm3PerKg: number;
  /** LCL sea revenue ton: chargeable kg per m3 of volume. */
  seaRevenueKgPerM3: number;
}

export interface ShippingWeightResult {
  type: ShippingFlangeType;
  typeName: string;
  pressureClass: number;
  classLabel: string;
  /** True when the dataset flags this pressure class row as approximate. */
  classApproximate: boolean;
  nps: string;
  npsMm: number;
  odIn: number;
  thicknessIn: number;
  boltCount: number;
  quantity: number;

  /** One bare flange. */
  unitWeightKg: number;
  unitWeightLb: number;

  /** quantity x unit weight, net goods only. */
  batchWeightKg: number;
  batchWeightLb: number;

  /** Batch weight after PACKAGING_WEIGHT_FACTOR. */
  cratedWeightKg: number;
  cratedWeightLb: number;

  /** Bounding cylinder of one flange: OD x minimum thickness. */
  pieceEnvelopeCm3: number;
  pieceEnvelopeIn3: number;

  /** Packed shipment volume after the stacking and crate-void factors. */
  packedVolumeCm3: number;
  packedVolumeIn3: number;
  packedVolumeM3: number;
  packedVolumeFt3: number;

  /** Dimensional weight for air and LCL sea, and the billed weight. */
  airVolumetricWeightKg: number;
  seaVolumetricWeightKg: number;
  chargeableAirKg: number;
  chargeableSeaKg: number;
  shippingWeightKg: number;
  shippingWeightLb: number;

  assumptions: ShippingAssumptions;
}

/* ================================================================== */
/* Unit conversion                                                     */
/* ================================================================== */

/** Pounds per kilogram (same constant as src/lib/flange-calculations.ts). */
export const KG_TO_LB = 2.2046226218;
/** Kilograms per pound. */
export const LB_TO_KG = 0.45359237;
export const MM_PER_INCH = 25.4;
export const CM3_PER_IN3 = 16.387064;
export const CM3_PER_FT3 = 28316.846592;

export function toWeightUnit(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kg * KG_TO_LB : kg;
}

export function toVolumeUnit(cm3: number, unit: VolumeUnit): number {
  return unit === 'in3' ? cm3 / CM3_PER_IN3 : cm3;
}

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return value;
  return to === 'lb' ? value * KG_TO_LB : value * LB_TO_KG;
}

export function convertVolume(value: number, from: VolumeUnit, to: VolumeUnit): number {
  if (from === to) return value;
  return to === 'in3' ? value / CM3_PER_IN3 : value * CM3_PER_IN3;
}

/* ================================================================== */
/* Documented assumptions (the numbers the page must quote)            */
/* ================================================================== */

/**
 * Crating / packaging weight factor.
 *
 * Shipped weight is not the weight of bare steel: export crates, pallets,
 * strapping, VCI wrapping and dunnage add roughly 12-18 % for flange batches.
 * We use 1.15, i.e. crated weight = batch weight x 1.15.
 */
export const PACKAGING_WEIGHT_FACTOR = 1.15;

/**
 * Stacking (nesting) volume factor.
 *
 * Each flange is modelled as its bounding cylinder (OD x minimum thickness).
 * Stacked face-to-face the raised faces, bolt-hole relief and hub ends
 * interleave, so the stack needs about 10 % less height than the sum of the
 * individual envelopes: 0.90.
 */
export const STACKING_VOLUME_FACTOR = 0.9;

/**
 * Crate void factor.
 *
 * Space that the stack does not fill inside the crate: pallet base, corner
 * battens, crate walls, and the tapered hub of weld-neck pieces.
 * 1.25 = 25 % extra volume.
 */
export const CRATE_VOID_FACTOR = 1.25;

/**
 * Air-freight dimensional divisor (IATA volumetric weight):
 * chargeable kg = volume in cm3 / 6000.
 */
export const AIR_VOLUMETRIC_DIVISOR_CM3_PER_KG = 6000;

/**
 * LCL sea freight revenue ton: 1 m3 = 1000 chargeable kg.
 */
export const SEA_REVENUE_KG_PER_M3 = 1000;

/* ================================================================== */
/* Flange types                                                        */
/* ================================================================== */

/**
 * Piece-weight factors relative to the weld-neck (WN) reference column
 * `approxKgWN` in src/data/flange-b165.json.
 *
 * The dataset stores exactly one reference weight per class/NPS pair (the
 * weld-neck value). The other ASME B16.5 types are derived from it with the
 * planning factors below, which are typical catalogue ratios for carbon-steel
 * flanges. They are good enough for freight (dominated by packaging and
 * dimensional weight) but are NOT a substitute for a mill weight certificate.
 *
 *   WN  1.00  reference column, no adjustment
 *   SO  0.92  straight hub, lighter than the tapered weld-neck hub
 *   BL  1.12  solid disc, no bore
 *   SW  0.95  hub family of the slip-on with a deeper socket
 *   THD 0.95  same body as the slip-on / socket-weld
 *   LJ  0.88  thin rotating ring, the lightest of the group
 */
export const TYPE_WEIGHT_FACTORS: Record<ShippingFlangeType, number> = {
  WN: 1.0,
  SO: 0.92,
  BL: 1.12,
  SW: 0.95,
  THD: 0.95,
  LJ: 0.88,
};

export const SHIPPING_FLANGE_TYPE_INFO: ShippingFlangeTypeInfo[] = [
  { id: 'WN', name: 'Weld Neck', weightFactor: TYPE_WEIGHT_FACTORS.WN, note: 'Reference weight, taken straight from approxKgWN.' },
  { id: 'SO', name: 'Slip On', weightFactor: TYPE_WEIGHT_FACTORS.SO, note: 'Straight hub, slightly lighter than the weld-neck reference.' },
  { id: 'BL', name: 'Blind', weightFactor: TYPE_WEIGHT_FACTORS.BL, note: 'Solid disc without a bore, heavier than the reference.' },
  { id: 'SW', name: 'Socket Weld', weightFactor: TYPE_WEIGHT_FACTORS.SW, note: 'Slip-on hub family with a socket bore.' },
  { id: 'THD', name: 'Threaded', weightFactor: TYPE_WEIGHT_FACTORS.THD, note: 'Slip-on hub family with a threaded bore.' },
  { id: 'LJ', name: 'Lap Joint', weightFactor: TYPE_WEIGHT_FACTORS.LJ, note: 'Thin rotating ring, the lightest type in the set.' },
];

const TYPE_INFO_BY_ID = Object.fromEntries(
  SHIPPING_FLANGE_TYPE_INFO.map((t) => [t.id, t])
) as Record<ShippingFlangeType, ShippingFlangeTypeInfo>;

/* ================================================================== */
/* Dataset access (read-only)                                          */
/* ================================================================== */

interface B165NpsEntry {
  nps: string;
  slug: string;
  npsMm: number;
  odIn: number;
  bcdIn: number;
  boltCount: number;
  boltSizeIn: string;
  boltHoleDiaIn: number;
  rfOdIn: number;
  minThkIn: number;
  approxKgWN: number;
}

interface B165ClassData {
  class: number;
  slug: string;
  label: string;
  maxPressureBar: number;
  maxPressurePsi: number;
  approximate: boolean;
  npsEntries: B165NpsEntry[];
}

const CLASS_DATA = flangeData.classes as B165ClassData[];

/** Pressure classes that actually have rows in src/data/flange-b165.json. */
export const SHIPPING_PRESSURE_CLASSES: number[] = CLASS_DATA.map((c) => c.class);

/* ================================================================== */
/* Input normalisation                                                 */
/* ================================================================== */

function normalizeNpsInput(value: string | number): string {
  return String(value)
    .trim()
    .replace(/^dn[\s-]*/i, '')
    .replace(/^nps[\s-]*/i, '')
    .replace(/\s+/g, '-')
    .replace(/_/g, '-')
    .replace(/\u0022/g, '')
    .trim();
}

function parsePressureClass(value: number | string): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.trunc(value) : null;
  }
  const match = String(value).match(/\d+/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function findNpsEntry(
  classData: B165ClassData,
  nps: string | number
): B165NpsEntry | null {
  const label = normalizeNpsInput(nps);
  if (label === '') return null;

  const byLabel = classData.npsEntries.find(
    (entry) => normalizeNpsInput(entry.nps) === label
  );
  if (byLabel) return byLabel;

  // Metric fallback: '50', 'DN50' or the number 50 -> NPS 2 (npsMm 50).
  const numeric = typeof nps === 'number' ? nps : Number(label);
  if (Number.isFinite(numeric)) {
    const byMm = classData.npsEntries.find((entry) => entry.npsMm === numeric);
    if (byMm) return byMm;
  }

  return null;
}

interface ResolvedSelection {
  typeId: ShippingFlangeType;
  classData: B165ClassData;
  entry: B165NpsEntry;
}

function resolveSelection(
  type: string,
  pressureClass: number | string,
  nps: string | number
): ResolvedSelection | null {
  const typeId = String(type).trim().toUpperCase() as ShippingFlangeType;
  if (!Object.prototype.hasOwnProperty.call(TYPE_WEIGHT_FACTORS, typeId)) return null;

  const cls = parsePressureClass(pressureClass);
  if (cls === null) return null;

  // The dataset has no Class 400 rows, so 400 returns null instead of an
  // interpolated weight.
  const classData = CLASS_DATA.find((c) => c.class === cls);
  if (!classData) return null;

  const entry = findNpsEntry(classData, nps);
  if (!entry) return null;

  return { typeId, classData, entry };
}

/* ================================================================== */
/* Public API                                                          */
/* ================================================================== */

/**
 * Estimate single-piece weight, batch weight, packed volume and the
 * chargeable shipping weight for a batch of ASME B16.5 flanges.
 *
 * @param type          ASME B16.5 flange type: WN | SO | BL | SW | THD | LJ
 * @param pressureClass ASME class number (or text such as 'Class 150', '150#')
 * @param nps           nominal pipe size label ('1/2', '2', '2-1/2'), a spaced
 *                      variant ('1 1/2') or the metric DN size (50 -> NPS 2)
 * @param quantity      number of flanges in the batch (positive integer)
 * @returns the full estimate, or null when the type/class/NPS combination is
 *          not covered by the ASME B16.5 dataset (never an invented weight)
 */
export function calculateShippingWeight(
  type: ShippingFlangeType | string,
  pressureClass: number | string,
  nps: string | number,
  quantity: number
): ShippingWeightResult | null {
  const selection = resolveSelection(type, pressureClass, nps);
  if (!selection) return null;

  if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
    return null;
  }

  const { typeId, classData, entry } = selection;
  if (!(entry.approxKgWN > 0) || !(entry.odIn > 0) || !(entry.minThkIn > 0)) {
    return null;
  }

  const info = TYPE_INFO_BY_ID[typeId];
  const typeWeightFactor = TYPE_WEIGHT_FACTORS[typeId];

  // 1. Weight: one piece -> batch -> crated shipment.
  const unitWeightKg = entry.approxKgWN * typeWeightFactor;
  const batchWeightKg = unitWeightKg * quantity;
  const cratedWeightKg = batchWeightKg * PACKAGING_WEIGHT_FACTOR;

  // 2. Volume: bounding cylinder of one piece (OD x minimum thickness),
  //    then the stacking and crate-void factors.
  const odMm = entry.odIn * MM_PER_INCH;
  const thicknessMm = entry.minThkIn * MM_PER_INCH;
  const pieceEnvelopeCm3 = ((Math.PI / 4) * odMm * odMm * thicknessMm) / 1000;
  const stackedVolumeCm3 = pieceEnvelopeCm3 * quantity * STACKING_VOLUME_FACTOR;
  const packedVolumeCm3 = stackedVolumeCm3 * CRATE_VOID_FACTOR;
  const packedVolumeM3 = packedVolumeCm3 / 1_000_000;

  // 3. Dimensional weight and the billed (chargeable) weight.
  const airVolumetricWeightKg = packedVolumeCm3 / AIR_VOLUMETRIC_DIVISOR_CM3_PER_KG;
  const seaVolumetricWeightKg = packedVolumeM3 * SEA_REVENUE_KG_PER_M3;
  const chargeableAirKg = Math.max(cratedWeightKg, airVolumetricWeightKg);
  const chargeableSeaKg = Math.max(cratedWeightKg, seaVolumetricWeightKg);
  // Conservative figure for a quote page: the worse of air and LCL sea.
  const shippingWeightKg = Math.max(chargeableAirKg, chargeableSeaKg);

  return {
    type: typeId,
    typeName: info.name,
    pressureClass: classData.class,
    classLabel: classData.label,
    classApproximate: classData.approximate,
    nps: entry.nps,
    npsMm: entry.npsMm,
    odIn: entry.odIn,
    thicknessIn: entry.minThkIn,
    boltCount: entry.boltCount,
    quantity,

    unitWeightKg,
    unitWeightLb: toWeightUnit(unitWeightKg, 'lb'),
    batchWeightKg,
    batchWeightLb: toWeightUnit(batchWeightKg, 'lb'),
    cratedWeightKg,
    cratedWeightLb: toWeightUnit(cratedWeightKg, 'lb'),

    pieceEnvelopeCm3,
    pieceEnvelopeIn3: toVolumeUnit(pieceEnvelopeCm3, 'in3'),
    packedVolumeCm3,
    packedVolumeIn3: toVolumeUnit(packedVolumeCm3, 'in3'),
    packedVolumeM3,
    packedVolumeFt3: packedVolumeCm3 / CM3_PER_FT3,

    airVolumetricWeightKg,
    seaVolumetricWeightKg,
    chargeableAirKg,
    chargeableSeaKg,
    shippingWeightKg,
    shippingWeightLb: toWeightUnit(shippingWeightKg, 'lb'),

    assumptions: {
      typeWeightFactor,
      packagingWeightFactor: PACKAGING_WEIGHT_FACTOR,
      stackingVolumeFactor: STACKING_VOLUME_FACTOR,
      crateVoidFactor: CRATE_VOID_FACTOR,
      airVolumetricDivisorCm3PerKg: AIR_VOLUMETRIC_DIVISOR_CM3_PER_KG,
      seaRevenueKgPerM3: SEA_REVENUE_KG_PER_M3,
    },
  };
}

/**
 * Alias, symmetric with computeFlangeWeight() in src/lib/flange-calculations.ts.
 */
export const computeShippingWeight = calculateShippingWeight;

/**
 * True when the combination is covered by the ASME B16.5 dataset (i.e. when
 * calculateShippingWeight() would return a result for a positive quantity).
 */
export function isSupportedShippingCombination(
  type: ShippingFlangeType | string,
  pressureClass: number | string,
  nps: string | number
): boolean {
  const selection = resolveSelection(type, pressureClass, nps);
  if (!selection) return false;
  const { entry } = selection;
  return entry.approxKgWN > 0 && entry.odIn > 0 && entry.minThkIn > 0;
}
