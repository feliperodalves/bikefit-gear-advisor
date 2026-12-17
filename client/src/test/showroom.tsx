import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { PreRaceRequestSchema, computeTirePressure, type BikeType, type PreRaceResponse } from '@bikefit/shared';
import { App } from '../App';
import { EMPTY_FLEET, FLEET_STORAGE_KEY, FleetProvider, addBike, type FleetState } from '../state/fleetStore';

/** Stubs fetch with a checklist whose pressures come from the shared calculator. */
export function mockChecklist() {
  const fn = vi.fn((_url: string, init: RequestInit) => {
    const req = PreRaceRequestSchema.parse(JSON.parse(init.body as string));
    const body: PreRaceResponse = {
      source: 'deterministic',
      ready: true,
      safetyBlockers: [],
      drivetrainTasks: [],
      setupTasks: [],
      tirePressure: computeTirePressure(
        { systemWeightKg: req.systemWeightKg, tireWidthMm: req.tireWidthMm, tireSetup: req.tireSetup, weather: req.event.expectedWeather },
        req.bikeType,
      ),
      checklist: [],
    };
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** Seeds a fleet and opens the showroom of bike `index`. */
export function openShowroom(types: BikeType[], index = 0, withSampleWear = false) {
  let fleet: FleetState = EMPTY_FLEET;
  types.forEach((bikeType, i) => (fleet = addBike(fleet, { name: `Bike ${i + 1}`, description: `${bikeType} desc`, bikeType, withSampleWear })));
  localStorage.setItem(FLEET_STORAGE_KEY, JSON.stringify(fleet));
  window.location.hash = `#/bike/${fleet.bikes[index].id}`;
  render(<FleetProvider><App /></FleetProvider>);
  return fleet;
}
