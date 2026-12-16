import { barToPsi } from './rules';
import type { BikeType, MtbTireWidth, TireWidth } from './schemas';

/*
 * Tire pressure formula (architect decision: the rules doc lists the inputs, not a formula).
 *
 *   wheelLoadKg = systemWeightKg × split          split: front 0.45, rear 0.55
 *   bar         = PRESSURE_K × wheelLoadKg / tireWidthMm
 *   bar        -= 0.2 if tubeless, 0.3 if wet
 *   bar         = clamp(bar, 3.5, 7.5), rounded to 0.05 bar
 *   psi         = bar × 14.5038 (display only)
 *
 * PRESSURE_K = 3.75 gives ≈ 4.5 / 5.5 bar front/rear for 75 kg on 28 mm clinchers in the dry.
 */
export const LOAD_SPLIT = { front: 0.45, rear: 0.55 } as const;
export const PRESSURE_K = 3.75;
export const TUBELESS_OFFSET_BAR = -0.2;
export const WET_OFFSET_BAR = -0.3;
export const PRESSURE_MIN_BAR = 3.5;
export const PRESSURE_MAX_BAR = 7.5;

export interface TirePressureInput {
  systemWeightKg: number;
  tireWidthMm: TireWidth | MtbTireWidth;
  tireSetup: 'clincher' | 'tubeless';
  weather: 'dry' | 'wet';
}

export interface Pressure {
  bar: number;
  psi: number;
}

/** Trail curve (2.2"–2.5" tires): same formula, MTB constants. 85 kg / 61 mm tubeless dry ≈ 1.45 / 1.95 bar. */
export const MTB_PRESSURE = {
  split: { front: 0.43, rear: 0.57 },
  k: 2.65,
  tubeless: -0.15,
  wet: -0.1,
  min: 1.2,
  max: 2.4,
} as const;

const ROAD_PRESSURE = {
  split: LOAD_SPLIT,
  k: PRESSURE_K,
  tubeless: TUBELESS_OFFSET_BAR,
  wet: WET_OFFSET_BAR,
  min: PRESSURE_MIN_BAR,
  max: PRESSURE_MAX_BAR,
};

export function computeTirePressure(input: TirePressureInput, bikeType: BikeType = 'road'): { front: Pressure; rear: Pressure } {
  const p = bikeType === 'mtb' ? MTB_PRESSURE : ROAD_PRESSURE;
  const wheel = (split: number): Pressure => {
    let bar = (p.k * input.systemWeightKg * split) / input.tireWidthMm;
    if (input.tireSetup === 'tubeless') bar += p.tubeless;
    if (input.weather === 'wet') bar += p.wet;
    bar = Math.min(p.max, Math.max(p.min, bar));
    bar = Math.round(bar * 20) / 20;
    return { bar, psi: barToPsi(bar) };
  };
  return { front: wheel(p.split.front), rear: wheel(p.split.rear) };
}
