import { barToPsi } from './rules';
import type { TireWidth } from './schemas';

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
  tireWidthMm: TireWidth;
  tireSetup: 'clincher' | 'tubeless';
  weather: 'dry' | 'wet';
}

export interface Pressure {
  bar: number;
  psi: number;
}

export function computeTirePressure(input: TirePressureInput): { front: Pressure; rear: Pressure } {
  const wheel = (split: number): Pressure => {
    let bar = (PRESSURE_K * input.systemWeightKg * split) / input.tireWidthMm;
    if (input.tireSetup === 'tubeless') bar += TUBELESS_OFFSET_BAR;
    if (input.weather === 'wet') bar += WET_OFFSET_BAR;
    bar = Math.min(PRESSURE_MAX_BAR, Math.max(PRESSURE_MIN_BAR, bar));
    bar = Math.round(bar * 20) / 20;
    return { bar, psi: barToPsi(bar) };
  };
  return { front: wheel(LOAD_SPLIT.front), rear: wheel(LOAD_SPLIT.rear) };
}
