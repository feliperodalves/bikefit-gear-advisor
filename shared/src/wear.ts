import {
  HILLY_COMPONENTS,
  HILLY_MULTIPLIER,
  WEAR_COMPONENTS,
  WEAR_THRESHOLDS,
  WET_COMPONENTS,
  WET_MULTIPLIER,
  type ThresholdComponent,
  type WearComponent,
} from './rules';
import type { HealthState } from './schemas';

export interface RideConditions {
  distanceKm: number;
  terrain: 'flat' | 'hilly';
  weather: 'dry' | 'wet';
}

/** Multiplier for one component. Hilly + wet takes the max of the two, never their product. */
export function wearMultiplier(component: WearComponent, terrain: RideConditions['terrain'], weather: RideConditions['weather']): number {
  const hilly = terrain === 'hilly' && HILLY_COMPONENTS.includes(component) ? HILLY_MULTIPLIER : 1;
  const wet = weather === 'wet' && WET_COMPONENTS.includes(component) ? WET_MULTIPLIER : 1;
  return Math.max(hilly, wet);
}

/** Effective km per component for one ride. */
export function computeEffectiveKm({ distanceKm, terrain, weather }: RideConditions): Record<WearComponent, number> {
  return Object.fromEntries(
    WEAR_COMPONENTS.map((c) => [c, distanceKm * wearMultiplier(c, terrain, weather)]),
  ) as Record<WearComponent, number>;
}

/** healthy < warning ≤ warning < critical ≤ critical. */
export function componentState(component: ThresholdComponent, effectiveKm: number): HealthState {
  const { warningKm, criticalKm } = WEAR_THRESHOLDS[component];
  if (effectiveKm >= criticalKm) return 'critical';
  if (effectiveKm >= warningKm) return 'warning';
  return 'healthy';
}
