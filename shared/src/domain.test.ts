import { describe, expect, it } from 'vitest';
import {
  AdjustmentSchema,
  FIT_MATRIX,
  PSI_PER_BAR,
  WEAR_THRESHOLDS,
  componentState,
  computeEffectiveKm,
  computeTirePressure,
  getComponentLabel,
  getFitMatrix,
  type ThresholdComponent,
} from './index';

describe('computeEffectiveKm', () => {
  it('flat + dry is 1.0x for every component', () => {
    const km = computeEffectiveKm({ distanceKm: 100, terrain: 'flat', weather: 'dry' });
    for (const v of Object.values(km)) expect(v).toBe(100);
  });

  it('hilly + dry is 1.2x for chain, cassette, chainrings, brake pads only', () => {
    const km = computeEffectiveKm({ distanceKm: 100, terrain: 'hilly', weather: 'dry' });
    for (const c of ['chain', 'cassette', 'chainrings', 'brake_pads'] as const) expect(km[c]).toBeCloseTo(120);
    for (const c of ['tire_front', 'tire_rear', 'bearings', 'cables', 'bar_tape'] as const) expect(km[c]).toBe(100);
  });

  it('flat + wet is 1.5x for chain, cassette, brake pads, bearings only', () => {
    const km = computeEffectiveKm({ distanceKm: 100, terrain: 'flat', weather: 'wet' });
    for (const c of ['chain', 'cassette', 'brake_pads', 'bearings'] as const) expect(km[c]).toBe(150);
    for (const c of ['chainrings', 'tire_front', 'tire_rear', 'cables', 'bar_tape'] as const) expect(km[c]).toBe(100);
  });

  it('hilly + wet takes the max per component, never the product', () => {
    const km = computeEffectiveKm({ distanceKm: 100, terrain: 'hilly', weather: 'wet' });
    expect(km.chain).toBe(150);
    expect(km.cassette).toBe(150);
    expect(km.brake_pads).toBe(150);
    expect(km.chainrings).toBeCloseTo(120);
    expect(km.tire_front).toBe(100);
    expect(km.tire_rear).toBe(100);
    for (const v of Object.values(km)) expect(v).toBeLessThan(180);
  });
});

describe('componentState', () => {
  const expected: Record<ThresholdComponent, [number, number]> = {
    chain: [2500, 3500],
    cassette: [7500, 10500],
    chainrings: [15000, 20000],
    tire_rear: [3500, 4500],
    tire_front: [5000, 6500],
    brake_pads: [2000, 3000],
    cables: [4000, 6000],
    bar_tape: [4000, 6000],
  };

  for (const [c, [warn, crit]] of Object.entries(expected) as [ThresholdComponent, [number, number]][]) {
    it(`${c}: healthy < ${warn} ≤ warning < ${crit} ≤ critical`, () => {
      expect(WEAR_THRESHOLDS[c]).toEqual({ warningKm: warn, criticalKm: crit });
      expect(componentState(c, warn - 1)).toBe('healthy');
      expect(componentState(c, warn)).toBe('warning');
      expect(componentState(c, crit - 1)).toBe('warning');
      expect(componentState(c, crit)).toBe('critical');
      expect(componentState(c, crit + 1000)).toBe('critical');
    });
  }
});

describe('AdjustmentSchema', () => {
  const base = { parameter: 'saddle_tilt', zone: 'saddle', direction: 'level', rationale: 'r' };

  it('accepts deg, bar and clicks units', () => {
    expect(AdjustmentSchema.safeParse({ ...base, target: -1.5, min: -1.5, max: 0, unit: 'deg' }).success).toBe(true);
    expect(
      AdjustmentSchema.safeParse({ ...base, parameter: 'front_tire_pressure', zone: 'wheels_brakes', direction: 'decrease', target: -0.5, min: -0.7, max: -0.35, unit: 'bar' }).success,
    ).toBe(true);
    expect(
      AdjustmentSchema.safeParse({ ...base, parameter: 'shoe_closure', zone: 'drivetrain', direction: 'loosen', target: 2, min: 1, max: 2, unit: 'clicks' }).success,
    ).toBe(true);
  });

  it('rejects an unknown unit', () => {
    expect(AdjustmentSchema.safeParse({ ...base, target: 5, min: 0, max: 5, unit: 'inch' }).success).toBe(false);
  });

  it('every matrix adjustment is schema-valid', () => {
    for (const row of Object.values(FIT_MATRIX)) for (const a of row.adjustments) expect(AdjustmentSchema.parse(a)).toEqual(a);
  });
});

describe('computeTirePressure', () => {
  const baseline = { systemWeightKg: 75, tireWidthMm: 28, tireSetup: 'clincher', weather: 'dry' } as const;

  it('baseline: front < rear, within 3.5–7.5 bar, psi = bar × 14.5038', () => {
    const p = computeTirePressure(baseline);
    expect(p.front.bar).toBeLessThan(p.rear.bar);
    for (const w of [p.front, p.rear]) {
      expect(w.bar).toBeGreaterThanOrEqual(3.5);
      expect(w.bar).toBeLessThanOrEqual(7.5);
      expect(w.psi).toBeCloseTo(w.bar * PSI_PER_BAR, 6);
    }
  });

  it('wider tire, tubeless or wet each lower the pressure', () => {
    const b = computeTirePressure(baseline);
    for (const variant of [{ tireWidthMm: 32 }, { tireSetup: 'tubeless' }, { weather: 'wet' }] as const) {
      const p = computeTirePressure({ ...baseline, ...variant });
      expect(p.front.bar).toBeLessThan(b.front.bar);
      expect(p.rear.bar).toBeLessThan(b.rear.bar);
    }
  });

  it('clamps to 3.5–7.5 bar', () => {
    expect(computeTirePressure({ ...baseline, systemWeightKg: 200, tireWidthMm: 25 }).rear.bar).toBe(7.5);
    expect(computeTirePressure({ ...baseline, systemWeightKg: 40, tireWidthMm: 32, weather: 'wet' }).front.bar).toBe(3.5);
  });
});

describe('MTB domain', () => {
  const mtb = { systemWeightKg: 85, tireWidthMm: 61, tireSetup: 'tubeless', weather: 'dry' } as const;

  it('85 kg / 61 mm tubeless dry: front < rear, within 1.20�2.40 bar', () => {
    const p = computeTirePressure(mtb, 'mtb');
    expect(p.front.bar).toBeCloseTo(1.45, 2);
    expect(p.rear.bar).toBeCloseTo(1.95, 2);
    expect(p.front.bar).toBeLessThan(p.rear.bar);
    for (const w of [p.front, p.rear]) {
      expect(w.bar).toBeGreaterThanOrEqual(1.2);
      expect(w.bar).toBeLessThanOrEqual(2.4);
      expect(w.psi).toBeCloseTo(w.bar * PSI_PER_BAR, 6);
    }
  });

  it('wet or wider (64 mm) lowers pressures', () => {
    const base = computeTirePressure(mtb, 'mtb');
    for (const p of [computeTirePressure({ ...mtb, weather: 'wet' }, 'mtb'), computeTirePressure({ ...mtb, tireWidthMm: 64 }, 'mtb')]) {
      expect(p.front.bar).toBeLessThan(base.front.bar);
      expect(p.rear.bar).toBeLessThan(base.rear.bar);
    }
  });

  it('MTB fit matrix adjustments are schema-valid and labels follow bike type', () => {
    for (const row of Object.values(getFitMatrix('mtb'))) for (const a of row.adjustments) AdjustmentSchema.parse(a);
    expect(getFitMatrix('road')).toBe(FIT_MATRIX);
    expect(getComponentLabel('bar_tape', 'mtb')).toBe('Handlebar grips');
    expect(getComponentLabel('bar_tape', 'road')).toBe('Bar tape');
  });
});
