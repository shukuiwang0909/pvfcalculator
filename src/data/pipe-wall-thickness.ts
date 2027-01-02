/**
 * Pipe wall thickness / schedule dimension dataset.
 *
 * Sources:
 *  - ASME B36.10M-2018, Table 1 (NPS outside diameters and wall thicknesses
 *    for welded and seamless wrought steel pipe, Sch 10/20/30/40/60/80/100/
 *    120/140/160, STD, XS, XXS)
 *  - ASME B36.19M-2018, Table 1 (stainless steel pipe, Sch 5S/10S/40S/80S)
 *
 * Units:
 *  - odMm / wallMm   : millimetres (mm)
 *  - odIn  / wallIn  : inches (in), OD per B36.10 Table 1, wall = mm/25.4
 *    rounded to 3 decimals (matches the inch values tabulated in the standards)
 *
 * Notes:
 *  - Only NPS + schedule combinations tabulated in the source standards are
 *    stored. getPipeSchedule() returns null for any other pair; nothing is
 *    interpolated or defaulted.
 *  - STD = Sch 40 for NPS 1/8"–10", Sch 30 for NPS 12"+ (B36.10).
 *  - XS  = Sch 80 for NPS 1/8"–8", Sch 60 for NPS 10"–12", Sch 40 for NPS 14"+.
 */

export type PipeStandard = 'B36.10' | 'B36.19';

export interface PipeScheduleEntry {
  scheduleId: string; // e.g. 'SCH40', 'SCH80S', 'STD', 'XS'
  label: string; // e.g. 'Sch 40', 'Sch 80S'
  wallMm: number;
  wallIn: number;
}

export interface PipeWallNps {
  nps: number;
  label: string; // e.g. '2"'
  odMm: number;
  odIn: number;
  entries: PipeScheduleEntry[];
}

const MM_PER_INCH = 25.4;

const toIn = (mm: number): number => Math.round((mm / MM_PER_INCH) * 1000) / 1000;

const entry = (scheduleId: string, label: string, wallMm: number): PipeScheduleEntry => ({
  scheduleId,
  label,
  wallMm,
  wallIn: toIn(wallMm),
});

/**
 * ASME B36.10M-2018 Table 1 — carbon/alloy steel pipe.
 * Schedules: 10, 20, 30, STD, 40, 60, XS, 80, 100, 120, 140, 160, XXS.
 */
export const B36_10_PIPE_DATA: PipeWallNps[] = [
  { nps: 0.125, label: '1/8"', odMm: 10.3, odIn: 0.405, entries: [
    entry('SCH10', 'Sch 10', 1.24),
    entry('STD', 'STD', 1.73),
    entry('SCH40', 'Sch 40', 1.73),
    entry('XS', 'XS', 2.41),
    entry('SCH80', 'Sch 80', 2.41),
  ]},
  { nps: 0.25, label: '1/4"', odMm: 13.7, odIn: 0.54, entries: [
    entry('SCH10', 'Sch 10', 1.65),
    entry('STD', 'STD', 2.24),
    entry('SCH40', 'Sch 40', 2.24),
    entry('XS', 'XS', 3.02),
    entry('SCH80', 'Sch 80', 3.02),
  ]},
  { nps: 0.375, label: '3/8"', odMm: 17.1, odIn: 0.675, entries: [
    entry('SCH10', 'Sch 10', 1.65),
    entry('STD', 'STD', 2.31),
    entry('SCH40', 'Sch 40', 2.31),
    entry('XS', 'XS', 3.2),
    entry('SCH80', 'Sch 80', 3.2),
  ]},
  { nps: 0.5, label: '1/2"', odMm: 21.3, odIn: 0.84, entries: [
    entry('SCH10', 'Sch 10', 2.11),
    entry('STD', 'STD', 2.77),
    entry('SCH40', 'Sch 40', 2.77),
    entry('XS', 'XS', 3.73),
    entry('SCH80', 'Sch 80', 3.73),
    entry('SCH160', 'Sch 160', 4.78),
    entry('XXS', 'XXS', 7.47),
  ]},
  { nps: 0.75, label: '3/4"', odMm: 26.7, odIn: 1.05, entries: [
    entry('SCH10', 'Sch 10', 2.11),
    entry('STD', 'STD', 2.87),
    entry('SCH40', 'Sch 40', 2.87),
    entry('XS', 'XS', 3.91),
    entry('SCH80', 'Sch 80', 3.91),
    entry('SCH160', 'Sch 160', 5.56),
    entry('XXS', 'XXS', 7.82),
  ]},
  { nps: 1, label: '1"', odMm: 33.4, odIn: 1.315, entries: [
    entry('SCH10', 'Sch 10', 2.77),
    entry('STD', 'STD', 3.38),
    entry('SCH40', 'Sch 40', 3.38),
    entry('XS', 'XS', 4.55),
    entry('SCH80', 'Sch 80', 4.55),
    entry('SCH160', 'Sch 160', 6.35),
    entry('XXS', 'XXS', 9.09),
  ]},
  { nps: 1.25, label: '1-1/4"', odMm: 42.2, odIn: 1.66, entries: [
    entry('SCH10', 'Sch 10', 2.77),
    entry('STD', 'STD', 3.56),
    entry('SCH40', 'Sch 40', 3.56),
    entry('XS', 'XS', 4.85),
    entry('SCH80', 'Sch 80', 4.85),
    entry('SCH160', 'Sch 160', 6.35),
    entry('XXS', 'XXS', 9.7),
  ]},
  { nps: 1.5, label: '1-1/2"', odMm: 48.3, odIn: 1.9, entries: [
    entry('SCH10', 'Sch 10', 2.77),
    entry('STD', 'STD', 3.68),
    entry('SCH40', 'Sch 40', 3.68),
    entry('XS', 'XS', 5.08),
    entry('SCH80', 'Sch 80', 5.08),
    entry('SCH160', 'Sch 160', 7.14),
    entry('XXS', 'XXS', 10.16),
  ]},
  { nps: 2, label: '2"', odMm: 60.3, odIn: 2.375, entries: [
    entry('SCH10', 'Sch 10', 3.18),
    entry('STD', 'STD', 3.91),
    entry('SCH40', 'Sch 40', 3.91),
    entry('XS', 'XS', 5.54),
    entry('SCH80', 'Sch 80', 5.54),
    entry('SCH160', 'Sch 160', 8.74),
    entry('XXS', 'XXS', 11.07),
  ]},
  { nps: 2.5, label: '2-1/2"', odMm: 73.0, odIn: 2.875, entries: [
    entry('SCH10', 'Sch 10', 4.78),
    entry('STD', 'STD', 5.16),
    entry('SCH40', 'Sch 40', 5.16),
    entry('XS', 'XS', 7.01),
    entry('SCH80', 'Sch 80', 7.01),
    entry('SCH160', 'Sch 160', 9.53),
    entry('XXS', 'XXS', 14.02),
  ]},
  { nps: 3, label: '3"', odMm: 88.9, odIn: 3.5, entries: [
    entry('SCH10', 'Sch 10', 4.78),
    entry('STD', 'STD', 5.49),
    entry('SCH40', 'Sch 40', 5.49),
    entry('XS', 'XS', 7.62),
    entry('SCH80', 'Sch 80', 7.62),
    entry('SCH160', 'Sch 160', 11.13),
    entry('XXS', 'XXS', 15.24),
  ]},
  { nps: 3.5, label: '3-1/2"', odMm: 101.6, odIn: 4.0, entries: [
    entry('SCH10', 'Sch 10', 3.05),
    entry('STD', 'STD', 5.74),
    entry('SCH40', 'Sch 40', 5.74),
    entry('XS', 'XS', 8.08),
    entry('SCH80', 'Sch 80', 8.08),
  ]},
  { nps: 4, label: '4"', odMm: 114.3, odIn: 4.5, entries: [
    entry('SCH10', 'Sch 10', 6.02),
    entry('STD', 'STD', 6.02),
    entry('SCH40', 'Sch 40', 6.02),
    entry('XS', 'XS', 8.56),
    entry('SCH80', 'Sch 80', 8.56),
    entry('SCH120', 'Sch 120', 11.13),
    entry('SCH160', 'Sch 160', 13.49),
    entry('XXS', 'XXS', 17.12),
  ]},
  { nps: 5, label: '5"', odMm: 141.3, odIn: 5.563, entries: [
    entry('SCH10', 'Sch 10', 3.4),
    entry('STD', 'STD', 6.55),
    entry('SCH40', 'Sch 40', 6.55),
    entry('SCH60', 'Sch 60', 9.53),
    entry('XS', 'XS', 9.53),
    entry('SCH80', 'Sch 80', 9.53),
    entry('SCH120', 'Sch 120', 15.88),
    entry('SCH160', 'Sch 160', 19.05),
    entry('XXS', 'XXS', 19.05),
  ]},
  { nps: 6, label: '6"', odMm: 168.3, odIn: 6.625, entries: [
    entry('SCH10', 'Sch 10', 7.11),
    entry('STD', 'STD', 7.11),
    entry('SCH40', 'Sch 40', 7.11),
    entry('SCH60', 'Sch 60', 10.97),
    entry('XS', 'XS', 10.97),
    entry('SCH80', 'Sch 80', 10.97),
    entry('SCH120', 'Sch 120', 14.27),
    entry('SCH160', 'Sch 160', 18.26),
    entry('XXS', 'XXS', 21.95),
  ]},
  { nps: 8, label: '8"', odMm: 219.1, odIn: 8.625, entries: [
    entry('SCH10', 'Sch 10', 8.18),
    entry('SCH20', 'Sch 20', 8.18),
    entry('SCH30', 'Sch 30', 8.18),
    entry('STD', 'STD', 8.18),
    entry('SCH40', 'Sch 40', 8.18),
    entry('SCH60', 'Sch 60', 12.7),
    entry('XS', 'XS', 12.7),
    entry('SCH80', 'Sch 80', 12.7),
    entry('SCH100', 'Sch 100', 15.09),
    entry('SCH120', 'Sch 120', 18.26),
    entry('SCH140', 'Sch 140', 20.62),
    entry('XXS', 'XXS', 22.23),
    entry('SCH160', 'Sch 160', 23.01),
  ]},
  { nps: 10, label: '10"', odMm: 273.0, odIn: 10.75, entries: [
    entry('SCH10', 'Sch 10', 9.27),
    entry('SCH20', 'Sch 20', 9.27),
    entry('SCH30', 'Sch 30', 9.27),
    entry('STD', 'STD', 9.27),
    entry('SCH40', 'Sch 40', 9.27),
    entry('XS', 'XS', 12.7),
    entry('SCH60', 'Sch 60', 15.09),
    entry('SCH80', 'Sch 80', 15.09),
    entry('SCH100', 'Sch 100', 18.26),
    entry('SCH120', 'Sch 120', 21.44),
    entry('SCH140', 'Sch 140', 25.4),
    entry('XXS', 'XXS', 25.4),
    entry('SCH160', 'Sch 160', 28.58),
  ]},
  { nps: 12, label: '12"', odMm: 323.8, odIn: 12.75, entries: [
    entry('SCH10', 'Sch 10', 9.53),
    entry('SCH20', 'Sch 20', 9.53),
    entry('STD', 'STD', 9.53),
    entry('SCH30', 'Sch 30', 10.31),
    entry('SCH40', 'Sch 40', 10.31),
    entry('XS', 'XS', 12.7),
    entry('SCH60', 'Sch 60', 14.27),
    entry('SCH80', 'Sch 80', 17.48),
    entry('SCH100', 'Sch 100', 20.62),
    entry('SCH120', 'Sch 120', 25.4),
    entry('SCH140', 'Sch 140', 28.58),
    entry('XXS', 'XXS', 25.4),
    entry('SCH160', 'Sch 160', 33.32),
  ]},
  { nps: 14, label: '14"', odMm: 355.6, odIn: 14.0, entries: [
    entry('SCH10', 'Sch 10', 9.53),
    entry('SCH20', 'Sch 20', 9.53),
    entry('STD', 'STD', 9.53),
    entry('SCH30', 'Sch 30', 11.13),
    entry('SCH40', 'Sch 40', 11.13),
    entry('XS', 'XS', 12.7),
    entry('SCH60', 'Sch 60', 15.09),
    entry('SCH80', 'Sch 80', 19.05),
    entry('SCH120', 'Sch 120', 27.79),
    entry('SCH160', 'Sch 160', 35.71),
  ]},
  { nps: 16, label: '16"', odMm: 406.4, odIn: 16.0, entries: [
    entry('SCH10', 'Sch 10', 9.53),
    entry('SCH20', 'Sch 20', 9.53),
    entry('STD', 'STD', 9.53),
    entry('SCH30', 'Sch 30', 12.7),
    entry('SCH40', 'Sch 40', 12.7),
    entry('XS', 'XS', 12.7),
    entry('SCH60', 'Sch 60', 16.66),
    entry('SCH80', 'Sch 80', 21.44),
    entry('SCH120', 'Sch 120', 30.96),
    entry('SCH160', 'Sch 160', 40.49),
  ]},
  { nps: 18, label: '18"', odMm: 457.2, odIn: 18.0, entries: [
    entry('SCH10', 'Sch 10', 9.53),
    entry('SCH20', 'Sch 20', 9.53),
    entry('STD', 'STD', 9.53),
    entry('SCH30', 'Sch 30', 14.27),
    entry('SCH40', 'Sch 40', 14.27),
    entry('XS', 'XS', 12.7),
    entry('SCH60', 'Sch 60', 19.05),
    entry('SCH80', 'Sch 80', 23.83),
    entry('SCH120', 'Sch 120', 34.93),
    entry('SCH160', 'Sch 160', 45.24),
  ]},
  { nps: 20, label: '20"', odMm: 508.0, odIn: 20.0, entries: [
    entry('SCH10', 'Sch 10', 9.53),
    entry('SCH20', 'Sch 20', 9.53),
    entry('STD', 'STD', 9.53),
    entry('SCH30', 'Sch 30', 15.09),
    entry('SCH40', 'Sch 40', 15.09),
    entry('XS', 'XS', 12.7),
    entry('SCH60', 'Sch 60', 20.62),
    entry('SCH80', 'Sch 80', 26.19),
    entry('SCH120', 'Sch 120', 38.1),
    entry('SCH160', 'Sch 160', 50.01),
  ]},
  { nps: 22, label: '22"', odMm: 558.8, odIn: 22.0, entries: [
    entry('SCH10', 'Sch 10', 5.54),
    entry('STD', 'STD', 9.53),
    entry('SCH40', 'Sch 40', 15.88),
    entry('XS', 'XS', 12.7),
    entry('SCH80', 'Sch 80', 22.23),
  ]},
  { nps: 24, label: '24"', odMm: 609.6, odIn: 24.0, entries: [
    entry('SCH10', 'Sch 10', 9.53),
    entry('SCH20', 'Sch 20', 9.53),
    entry('STD', 'STD', 9.53),
    entry('SCH30', 'Sch 30', 17.48),
    entry('SCH40', 'Sch 40', 17.48),
    entry('XS', 'XS', 12.7),
    entry('SCH60', 'Sch 60', 24.61),
    entry('SCH80', 'Sch 80', 30.96),
    entry('SCH120', 'Sch 120', 46.02),
    entry('SCH160', 'Sch 160', 59.54),
  ]},
];

/**
 * ASME B36.19M-2018 Table 1 — stainless steel pipe.
 * Schedules: 5S, 10S, 40S, 80S.
 */
export const B36_19_PIPE_DATA: PipeWallNps[] = [
  { nps: 0.125, label: '1/8"', odMm: 10.3, odIn: 0.405, entries: [
    entry('SCH10S', 'Sch 10S', 1.24),
    entry('SCH40S', 'Sch 40S', 1.73),
    entry('SCH80S', 'Sch 80S', 2.41),
  ]},
  { nps: 0.25, label: '1/4"', odMm: 13.7, odIn: 0.54, entries: [
    entry('SCH10S', 'Sch 10S', 1.65),
    entry('SCH40S', 'Sch 40S', 2.24),
    entry('SCH80S', 'Sch 80S', 3.02),
  ]},
  { nps: 0.375, label: '3/8"', odMm: 17.1, odIn: 0.675, entries: [
    entry('SCH10S', 'Sch 10S', 1.65),
    entry('SCH40S', 'Sch 40S', 2.31),
    entry('SCH80S', 'Sch 80S', 3.2),
  ]},
  { nps: 0.5, label: '1/2"', odMm: 21.3, odIn: 0.84, entries: [
    entry('SCH5S', 'Sch 5S', 1.65),
    entry('SCH10S', 'Sch 10S', 2.11),
    entry('SCH40S', 'Sch 40S', 2.77),
    entry('SCH80S', 'Sch 80S', 3.73),
  ]},
  { nps: 0.75, label: '3/4"', odMm: 26.7, odIn: 1.05, entries: [
    entry('SCH5S', 'Sch 5S', 1.65),
    entry('SCH10S', 'Sch 10S', 2.11),
    entry('SCH40S', 'Sch 40S', 2.87),
    entry('SCH80S', 'Sch 80S', 3.91),
  ]},
  { nps: 1, label: '1"', odMm: 33.4, odIn: 1.315, entries: [
    entry('SCH5S', 'Sch 5S', 1.65),
    entry('SCH10S', 'Sch 10S', 2.77),
    entry('SCH40S', 'Sch 40S', 3.38),
    entry('SCH80S', 'Sch 80S', 4.55),
  ]},
  { nps: 1.25, label: '1-1/4"', odMm: 42.2, odIn: 1.66, entries: [
    entry('SCH5S', 'Sch 5S', 1.65),
    entry('SCH10S', 'Sch 10S', 2.77),
    entry('SCH40S', 'Sch 40S', 3.56),
    entry('SCH80S', 'Sch 80S', 4.85),
  ]},
  { nps: 1.5, label: '1-1/2"', odMm: 48.3, odIn: 1.9, entries: [
    entry('SCH5S', 'Sch 5S', 1.65),
    entry('SCH10S', 'Sch 10S', 2.77),
    entry('SCH40S', 'Sch 40S', 3.68),
    entry('SCH80S', 'Sch 80S', 5.08),
  ]},
  { nps: 2, label: '2"', odMm: 60.3, odIn: 2.375, entries: [
    entry('SCH5S', 'Sch 5S', 1.65),
    entry('SCH10S', 'Sch 10S', 2.77),
    entry('SCH40S', 'Sch 40S', 3.91),
    entry('SCH80S', 'Sch 80S', 5.54),
  ]},
  { nps: 2.5, label: '2-1/2"', odMm: 73.0, odIn: 2.875, entries: [
    entry('SCH5S', 'Sch 5S', 2.11),
    entry('SCH10S', 'Sch 10S', 3.05),
    entry('SCH40S', 'Sch 40S', 5.16),
    entry('SCH80S', 'Sch 80S', 7.01),
  ]},
  { nps: 3, label: '3"', odMm: 88.9, odIn: 3.5, entries: [
    entry('SCH5S', 'Sch 5S', 2.11),
    entry('SCH10S', 'Sch 10S', 3.05),
    entry('SCH40S', 'Sch 40S', 5.49),
    entry('SCH80S', 'Sch 80S', 7.62),
  ]},
  { nps: 3.5, label: '3-1/2"', odMm: 101.6, odIn: 4.0, entries: [
    entry('SCH5S', 'Sch 5S', 2.11),
    entry('SCH10S', 'Sch 10S', 3.05),
    entry('SCH40S', 'Sch 40S', 5.74),
    entry('SCH80S', 'Sch 80S', 8.08),
  ]},
  { nps: 4, label: '4"', odMm: 114.3, odIn: 4.5, entries: [
    entry('SCH5S', 'Sch 5S', 2.11),
    entry('SCH10S', 'Sch 10S', 3.05),
    entry('SCH40S', 'Sch 40S', 6.02),
    entry('SCH80S', 'Sch 80S', 8.56),
  ]},
  { nps: 5, label: '5"', odMm: 141.3, odIn: 5.563, entries: [
    entry('SCH5S', 'Sch 5S', 2.77),
    entry('SCH10S', 'Sch 10S', 3.4),
    entry('SCH40S', 'Sch 40S', 6.55),
    entry('SCH80S', 'Sch 80S', 9.53),
  ]},
  { nps: 6, label: '6"', odMm: 168.3, odIn: 6.625, entries: [
    entry('SCH5S', 'Sch 5S', 2.77),
    entry('SCH10S', 'Sch 10S', 3.4),
    entry('SCH40S', 'Sch 40S', 7.11),
    entry('SCH80S', 'Sch 80S', 10.97),
  ]},
  { nps: 8, label: '8"', odMm: 219.1, odIn: 8.625, entries: [
    entry('SCH5S', 'Sch 5S', 2.77),
    entry('SCH10S', 'Sch 10S', 3.76),
    entry('SCH40S', 'Sch 40S', 8.18),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 10, label: '10"', odMm: 273.0, odIn: 10.75, entries: [
    entry('SCH5S', 'Sch 5S', 3.4),
    entry('SCH10S', 'Sch 10S', 4.19),
    entry('SCH40S', 'Sch 40S', 9.27),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 12, label: '12"', odMm: 323.8, odIn: 12.75, entries: [
    entry('SCH5S', 'Sch 5S', 3.96),
    entry('SCH10S', 'Sch 10S', 4.57),
    entry('SCH40S', 'Sch 40S', 9.53),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 14, label: '14"', odMm: 355.6, odIn: 14.0, entries: [
    entry('SCH5S', 'Sch 5S', 3.96),
    entry('SCH10S', 'Sch 10S', 4.78),
    entry('SCH40S', 'Sch 40S', 9.53),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 16, label: '16"', odMm: 406.4, odIn: 16.0, entries: [
    entry('SCH5S', 'Sch 5S', 4.19),
    entry('SCH10S', 'Sch 10S', 4.78),
    entry('SCH40S', 'Sch 40S', 9.53),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 18, label: '18"', odMm: 457.2, odIn: 18.0, entries: [
    entry('SCH5S', 'Sch 5S', 4.19),
    entry('SCH10S', 'Sch 10S', 4.78),
    entry('SCH40S', 'Sch 40S', 9.53),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 20, label: '20"', odMm: 508.0, odIn: 20.0, entries: [
    entry('SCH5S', 'Sch 5S', 4.78),
    entry('SCH10S', 'Sch 10S', 5.54),
    entry('SCH40S', 'Sch 40S', 9.53),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 22, label: '22"', odMm: 558.8, odIn: 22.0, entries: [
    entry('SCH10S', 'Sch 10S', 5.54),
    entry('SCH40S', 'Sch 40S', 9.53),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
  { nps: 24, label: '24"', odMm: 609.6, odIn: 24.0, entries: [
    entry('SCH5S', 'Sch 5S', 5.54),
    entry('SCH10S', 'Sch 10S', 6.35),
    entry('SCH40S', 'Sch 40S', 9.53),
    entry('SCH80S', 'Sch 80S', 12.7),
  ]},
];

const DATASETS: Record<PipeStandard, PipeWallNps[]> = {
  'B36.10': B36_10_PIPE_DATA,
  'B36.19': B36_19_PIPE_DATA,
};

export interface PipeScheduleResult {
  standard: PipeStandard;
  nps: number;
  npsLabel: string;
  scheduleId: string;
  scheduleLabel: string;
  odMm: number;
  odIn: number;
  wallMm: number;
  wallIn: number;
}

/**
 * Pure lookup of a tabulated NPS + schedule dimension pair.
 *
 * Returns null for any unknown NPS, unknown schedule, or pair not tabulated in
 * the requested standard — never a derived or defaulted value. When `standard`
 * is omitted, B36.10 is searched first, then B36.19 (B36.19 shares the B36.10
 * OD series, so a B36.19-only schedule such as 5S resolves to B36.19).
 */
export function getPipeSchedule(
  nps: number,
  scheduleId: string,
  standard?: PipeStandard
): PipeScheduleResult | null {
  const id = scheduleId.trim().toUpperCase();
  const standards: PipeStandard[] = standard ? [standard] : ['B36.10', 'B36.19'];

  for (const std of standards) {
    const pipe = DATASETS[std].find(p => p.nps === nps);
    if (!pipe) continue;
    const sched = pipe.entries.find(e => e.scheduleId === id);
    if (!sched) continue;
    return {
      standard: std,
      nps: pipe.nps,
      npsLabel: pipe.label,
      scheduleId: sched.scheduleId,
      scheduleLabel: sched.label,
      odMm: pipe.odMm,
      odIn: pipe.odIn,
      wallMm: sched.wallMm,
      wallIn: sched.wallIn,
    };
  }
  return null;
}

/** Get all tabulated schedule entries for a given NPS in one standard. */
export function getPipeSchedulesForNps(nps: number, standard: PipeStandard): PipeScheduleEntry[] {
  const pipe = DATASETS[standard].find(p => p.nps === nps);
  return pipe ? pipe.entries : [];
}
