import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  WEAR_THRESHOLDS,
  computeEffectiveKm,
  type BikeType,
  type DiagnoseFitResponse,
  type MtbTireWidth,
  type RideConditions,
  type ThresholdComponent,
  type TireWidth,
} from '@bikefit/shared';

export const FLEET_STORAGE_KEY = 'bikefit.fleet.v2';
export const MAX_BIKES = 4;

export interface GearState {
  /** Effective km already on each component before the logged rides. */
  baseKm: Record<ThresholdComponent, number>;
  rides: RideConditions[];
  systemWeightKg: number;
  tireWidthMm: TireWidth | MtbTireWidth;
  tireSetup: 'tubeless' | 'clincher';
}

export type BikeSetup = Pick<GearState, 'systemWeightKg' | 'tireWidthMm' | 'tireSetup'>;

export interface BikeRecord {
  id: string;
  name: string;
  description: string;
  bikeType: BikeType;
  createdAt: string;
  gear: GearState;
  lastFit?: DiagnoseFitResponse | null;
}

export interface FleetState {
  version: 2;
  activeBikeId: string | null;
  bikes: BikeRecord[];
}

export interface NewBike {
  name: string;
  description: string;
  bikeType: BikeType;
  withSampleWear?: boolean;
}

export const EMPTY_FLEET: FleetState = { version: 2, activeBikeId: null, bikes: [] };

const DEFAULTS: Record<BikeType, BikeSetup> = {
  road: { systemWeightKg: 75, tireWidthMm: 28, tireSetup: 'tubeless' },
  mtb: { systemWeightKg: 85, tireWidthMm: 61, tireSetup: 'tubeless' },
};

const THRESHOLD_COMPONENTS = Object.keys(WEAR_THRESHOLDS) as ThresholdComponent[];
const ZERO_KM = Object.fromEntries(THRESHOLD_COMPONENTS.map((c) => [c, 0])) as Record<ThresholdComponent, number>;

/** Partially worn components, mirroring the v1 sample bike. */
export const SAMPLE_KM: Record<ThresholdComponent, number> = {
  chain: 2300, cassette: 6200, chainrings: 9000, tire_front: 3100, tire_rear: 3300, brake_pads: 2600, cables: 3600, bar_tape: 4300,
};

/** Base km plus every logged ride, via the shared calculator. */
export function bikeEffectiveKm(bike: BikeRecord): Record<ThresholdComponent, number> {
  const totals = { ...bike.gear.baseKm };
  for (const ride of bike.gear.rides) {
    const add = computeEffectiveKm(ride);
    for (const c of THRESHOLD_COMPONENTS) totals[c] += add[c];
  }
  return totals;
}

export function addBike(state: FleetState, input: NewBike): FleetState {
  if (state.bikes.length >= MAX_BIKES) throw new Error(`A fleet holds at most ${MAX_BIKES} bikes.`);
  const bike: BikeRecord = {
    id: crypto.randomUUID(),
    name: input.name,
    description: input.description,
    bikeType: input.bikeType,
    createdAt: new Date().toISOString(),
    gear: { baseKm: { ...(input.withSampleWear ? SAMPLE_KM : ZERO_KM) }, rides: [], ...DEFAULTS[input.bikeType] },
    lastFit: null,
  };
  return { ...state, bikes: [...state.bikes, bike], activeBikeId: bike.id };
}

function patchBike(state: FleetState, id: string, patch: (b: BikeRecord) => Partial<BikeRecord>): FleetState {
  return { ...state, bikes: state.bikes.map((b) => (b.id === id ? { ...b, ...patch(b) } : b)) };
}

const patchGear = (s: FleetState, id: string, patch: (g: GearState) => Partial<GearState>) => patchBike(s, id, (b) => ({ gear: { ...b.gear, ...patch(b.gear) } }));

export const updateBikeMeta = (s: FleetState, id: string, meta: Pick<BikeRecord, 'name' | 'description'>) => patchBike(s, id, () => meta);
export const logBikeRide = (s: FleetState, id: string, ride: RideConditions) => patchGear(s, id, (g) => ({ rides: [...g.rides, ride] }));
export const updateBikeSetup = (s: FleetState, id: string, patch: Partial<BikeSetup>) => patchGear(s, id, () => patch);
export const loadSampleWear = (s: FleetState, id: string) => patchGear(s, id, () => ({ baseKm: { ...SAMPLE_KM }, rides: [] }));
export const resetBikeWear = (s: FleetState, id: string) => patchGear(s, id, () => ({ baseKm: { ...ZERO_KM }, rides: [] }));
export const saveBikeFitResult = (s: FleetState, id: string, diagnosis: DiagnoseFitResponse) => patchBike(s, id, () => ({ lastFit: diagnosis }));

export function removeBike(state: FleetState, id: string): FleetState {
  const bikes = state.bikes.filter((b) => b.id !== id);
  const activeBikeId = state.activeBikeId === id ? (bikes[0]?.id ?? null) : state.activeBikeId;
  return { ...state, bikes, activeBikeId };
}

export function loadFleet(): FleetState {
  try {
    const parsed = JSON.parse(localStorage.getItem(FLEET_STORAGE_KEY) ?? 'null') as FleetState | null;
    if (parsed?.version === 2 && Array.isArray(parsed.bikes)) return parsed;
  } catch {
    // corrupt storage falls back to an empty fleet
  }
  return EMPTY_FLEET;
}

type Bound<F> = F extends (s: FleetState, ...args: infer A) => FleetState ? (...args: A) => void : never;

export interface FleetApi extends FleetState {
  addBike: Bound<typeof addBike>;
  updateBikeMeta: Bound<typeof updateBikeMeta>;
  removeBike: Bound<typeof removeBike>;
  logBikeRide: Bound<typeof logBikeRide>;
  updateBikeSetup: Bound<typeof updateBikeSetup>;
  loadSampleWear: Bound<typeof loadSampleWear>;
  resetBikeWear: Bound<typeof resetBikeWear>;
  saveBikeFitResult: Bound<typeof saveBikeFitResult>;
  setActiveBike: (id: string) => void;
}

const FleetContext = createContext<FleetApi | null>(null);

export function FleetProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FleetState>(loadFleet);
  useEffect(() => localStorage.setItem(FLEET_STORAGE_KEY, JSON.stringify(state)), [state]);

  const api: FleetApi = {
    ...state,
    // addBike validates against the current state so the 5th bike throws synchronously.
    addBike: (input) => setState(addBike(state, input)),
    updateBikeMeta: (id, meta) => setState((s) => updateBikeMeta(s, id, meta)),
    removeBike: (id) => setState((s) => removeBike(s, id)),
    logBikeRide: (id, ride) => setState((s) => logBikeRide(s, id, ride)),
    updateBikeSetup: (id, patch) => setState((s) => updateBikeSetup(s, id, patch)),
    loadSampleWear: (id) => setState((s) => loadSampleWear(s, id)),
    resetBikeWear: (id) => setState((s) => resetBikeWear(s, id)),
    saveBikeFitResult: (id, d) => setState((s) => saveBikeFitResult(s, id, d)),
    setActiveBike: (id) => setState((s) => ({ ...s, activeBikeId: id })),
  };
  return createElement(FleetContext.Provider, { value: api }, children);
}

export function useFleet(): FleetApi {
  const ctx = useContext(FleetContext);
  if (!ctx) throw new Error('useFleet must be used inside <FleetProvider>');
  return ctx;
}
