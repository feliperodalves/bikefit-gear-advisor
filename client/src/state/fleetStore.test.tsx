/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeEffectiveKm } from '@bikefit/shared';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  EMPTY_FLEET,
  FLEET_STORAGE_KEY,
  FleetProvider,
  MAX_BIKES,
  SAMPLE_KM,
  addBike,
  bikeEffectiveKm,
  loadFleet,
  loadSampleWear,
  logBikeRide,
  removeBike,
  resetBikeWear,
  useFleet,
  type FleetState,
} from './fleetStore';
import { THEME_STORAGE_KEY } from './theme';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

const road = { name: 'Roadie', description: 'Endurance', bikeType: 'road' as const };
const mtb = { name: 'Trail', description: 'Enduro', bikeType: 'mtb' as const };
const twoBikes = () => addBike(addBike(EMPTY_FLEET, road), mtb);

describe('theme', () => {
  it('defaults to dark, toggles to light, and persists across remounts', async () => {
    const { unmount } = render(<ThemeToggle />);
    expect(document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: /switch to light/i }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    unmount();
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: /switch to dark/i })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('index.css has no purple/violet/indigo tokens', () => {
    const css = readFileSync('client/src/index.css', 'utf8');
    expect(css).not.toMatch(/purple|violet|indigo/i);
  });
});

describe('fleetStore', () => {
  it('starts with an empty fleet on first run', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <FleetProvider>{children}</FleetProvider>;
    const { result } = renderHook(() => useFleet(), { wrapper });
    expect(result.current.bikes).toEqual([]);
    act(() => result.current.addBike(road));
    expect(JSON.parse(localStorage.getItem(FLEET_STORAGE_KEY)!).bikes).toHaveLength(1);
  });

  it('assigns road and mtb defaults with 0 km wear', () => {
    const [r, m] = twoBikes().bikes;
    expect(r.bikeType).toBe('road');
    expect(r.gear).toMatchObject({ tireWidthMm: 28, systemWeightKg: 75, tireSetup: 'tubeless' });
    expect(m.bikeType).toBe('mtb');
    expect(m.gear).toMatchObject({ tireWidthMm: 61, systemWeightKg: 85, tireSetup: 'tubeless' });
    for (const b of [r, m]) {
      expect(Object.keys(b.gear.baseKm)).toHaveLength(8);
      expect(Object.values(b.gear.baseKm).every((km) => km === 0)).toBe(true);
    }
    expect(addBike(EMPTY_FLEET, { ...road, withSampleWear: true }).bikes[0].gear.baseKm).toEqual(SAMPLE_KM);
  });

  it('logs rides only on the targeted bike', () => {
    const s = twoBikes();
    const ride = { distanceKm: 100, terrain: 'hilly', weather: 'wet' } as const;
    const next = logBikeRide(s, s.bikes[1].id, ride);
    const add = computeEffectiveKm(ride);
    expect(bikeEffectiveKm(next.bikes[1])).toEqual(Object.fromEntries(Object.keys(next.bikes[1].gear.baseKm).map((c) => [c, add[c as keyof typeof add]])));
    expect(bikeEffectiveKm(next.bikes[0]).chain).toBe(0);
  });

  it('loads and resets sample wear per bike', () => {
    let s = twoBikes();
    const [a, b] = s.bikes.map((x) => x.id);
    s = loadSampleWear(s, a);
    expect(s.bikes[0].gear.baseKm).toEqual(SAMPLE_KM);
    expect(s.bikes[1].gear.baseKm.chain).toBe(0);
    s = loadSampleWear(logBikeRide(s, b, { distanceKm: 50, terrain: 'flat', weather: 'dry' }), b);
    s = resetBikeWear(s, a);
    expect(bikeEffectiveKm(s.bikes[0]).chain).toBe(0);
    expect(s.bikes[1].gear.baseKm).toEqual(SAMPLE_KM);
    expect(s.bikes[1].gear.rides).toEqual([]);
  });

  it('rejects a 5th bike', () => {
    let s: FleetState = EMPTY_FLEET;
    for (let i = 0; i < MAX_BIKES; i++) s = addBike(s, road);
    expect(() => addBike(s, mtb)).toThrow();
  });

  it('removing a bike updates activeBikeId', () => {
    const s = twoBikes();
    const [a, b] = s.bikes.map((x) => x.id);
    expect(s.activeBikeId).toBe(b);
    expect(removeBike(s, b).activeBikeId).toBe(a);
    expect(removeBike(s, a).activeBikeId).toBe(b);
    expect(removeBike(removeBike(s, a), b)).toEqual(EMPTY_FLEET);
  });

  it('recovers from corrupt storage to an empty fleet', () => {
    localStorage.setItem(FLEET_STORAGE_KEY, '{not json');
    expect(loadFleet()).toEqual(EMPTY_FLEET);
    localStorage.setItem(FLEET_STORAGE_KEY, '{"version":2,"bikes":"nope"}');
    expect(loadFleet()).toEqual(EMPTY_FLEET);
  });
});
