import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreRaceRequestSchema, computeTirePressure, type BikeZone, type ChecklistTask, type PreRaceResponse } from '@bikefit/shared';
import { App } from '../App';
import { EMPTY_FLEET, FLEET_STORAGE_KEY, FleetProvider, addBike } from '../state/fleetStore';
import { GearTracker, SEED, STORAGE_KEY, totalEffectiveKm, type GearState } from './GearTracker';

const delta = (rides: GearState['rides']) => {
  const before = totalEffectiveKm({ ...SEED, rides: [] });
  const after = totalEffectiveKm({ ...SEED, rides });
  return Object.fromEntries(Object.keys(after).map((k) => [k, after[k as keyof typeof after] - before[k as keyof typeof before]]));
};

describe('totalEffectiveKm (shared multipliers)', () => {
  it('100 km wet: chain/cassette/pads +150, chainrings and tires +100', () => {
    expect(delta([{ distanceKm: 100, terrain: 'flat', weather: 'wet' }])).toMatchObject({
      chain: 150, cassette: 150, brake_pads: 150, chainrings: 100, tire_front: 100, tire_rear: 100,
    });
  });
  it('100 km hilly dry: drivetrain + pads +120, tires +100', () => {
    expect(delta([{ distanceKm: 100, terrain: 'hilly', weather: 'dry' }])).toMatchObject({
      chain: 120, cassette: 120, chainrings: 120, brake_pads: 120, tire_front: 100, tire_rear: 100,
    });
  });
  it('100 km hilly wet: max multiplier, never the product', () => {
    expect(delta([{ distanceKm: 100, terrain: 'hilly', weather: 'wet' }])).toMatchObject({
      chain: 150, cassette: 150, brake_pads: 150, chainrings: 120, tire_front: 100, tire_rear: 100,
    });
  });
});

function Harness() {
  const [zone, setZone] = useState<BikeZone | null>(null);
  return <GearTracker selectedZone={zone} onSelectZone={setZone} />;
}

const task = (id: string, category: ChecklistTask['category'], status: ChecklistTask['status']): ChecklistTask => ({
  id, category, zone: 'drivetrain', title: id, status, priority: status === 'fail' ? 1 : 3, detail: `${id} detail`,
});

function mockChecklist() {
  const fn = vi.fn((_url: string, init: RequestInit) => {
    const req = PreRaceRequestSchema.parse(JSON.parse(init.body as string));
    const body: PreRaceResponse = {
      source: 'deterministic',
      ready: false,
      safetyBlockers: [task('brake_pads', 'safety', 'fail')],
      drivetrainTasks: [task('lube', 'drivetrain', 'check')],
      setupTasks: [],
      tirePressure: computeTirePressure({ systemWeightKg: req.systemWeightKg, tireWidthMm: req.tireWidthMm, tireSetup: req.tireSetup, weather: req.event.expectedWeather }),
      checklist: [],
    };
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

const bar = (id: string) => document.querySelector<HTMLElement>(`[data-component="${id}"]`)!;
const hotspot = (zone: BikeZone) => document.querySelector<HTMLButtonElement>(`button[data-zone="${zone}"][aria-pressed]`)!;

async function logRide(user: ReturnType<typeof userEvent.setup>, km: string, terrain = 'flat', weather = 'dry') {
  await user.type(screen.getByLabelText('Distance (km)'), km);
  await user.selectOptions(screen.getByLabelText('Terrain'), terrain);
  await user.selectOptions(screen.getByLabelText('Weather'), weather);
  await user.click(screen.getByRole('button', { name: 'Log ride' }));
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('GearTracker', () => {
  it('loads the seed bike and turns the chain amber at 2,500 and rose at 3,500 effective km', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(bar('chain')).toHaveAttribute('data-state', 'healthy');
    expect(hotspot('drivetrain')).toHaveAttribute('data-state', 'healthy');
    expect(hotspot('wheels_brakes')).toHaveAttribute('data-state', 'warning'); // pads 2,600

    await logRide(user, '200'); // chain 2,500
    expect(bar('chain')).toHaveAttribute('data-state', 'warning');
    expect(bar('chain').querySelector('.bg-amber-400')).not.toBeNull();
    expect(hotspot('drivetrain')).toHaveAttribute('data-state', 'warning');

    await logRide(user, '1000'); // chain 3,500
    expect(bar('chain')).toHaveAttribute('data-state', 'critical');
    expect(bar('chain').querySelector('.bg-rose-500')).not.toBeNull();
    expect(hotspot('drivetrain')).toHaveAttribute('data-state', 'critical');
  });

  it('wheels_brakes takes the worst of tires and pads', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await logRide(user, '400'); // pads 3,000 → critical, tires still warning or below
    expect(bar('tire_front')).not.toHaveAttribute('data-state', 'critical');
    expect(hotspot('wheels_brakes')).toHaveAttribute('data-state', 'critical');
  });

  it('clicking a zone filters components; clicking a component selects its zone', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(hotspot('drivetrain'));
    const list = screen.getByRole('list', { name: 'Components' });
    expect(within(list).getAllByRole('button').map((b) => b.dataset.component)).toEqual(['chain', 'cassette', 'chainrings']);
    await user.click(hotspot('drivetrain'));
    await user.click(bar('brake_pads'));
    expect(hotspot('wheels_brakes')).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows cables and bar tape time rules as text', () => {
    render(<Harness />);
    expect(screen.getAllByText(/6 months.*12 months.*not tracked/)).toHaveLength(2);
  });

  it('persists rides across reloads and Reset restores the seed', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Harness />);
    await logRide(user, '200');
    unmount();
    render(<Harness />);
    expect(screen.getByText(/1 ride logged · 200 km/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).rides).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Reset to sample bike' }));
    expect(screen.getByText(/0 rides logged/)).toBeInTheDocument();
    expect(bar('chain')).toHaveAttribute('data-state', 'healthy');
  });

  it('generates a 160 km / 2,500 m / wet checklist in order, and 32 mm lowers both pressures', async () => {
    const fetchFn = mockChecklist();
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
    const sent = JSON.parse(fetchFn.mock.calls[0][1].body as string);
    expect(sent.event).toEqual({ distanceKm: 160, elevationGainM: 2500, expectedWeather: 'wet' });
    expect(sent.components.chain).toBe(2300);

    const result = await screen.findByRole('region', { name: 'Checklist result' });
    const headings = within(result).getAllByRole('heading').map((h) => h.textContent);
    expect(headings).toEqual(['Safety-critical blockers', 'Drivetrain', 'Tire pressure']);
    const read = () =>
      ['front', 'rear'].map((p) => screen.getByTestId(`pressure-${p}`).textContent!.match(/([\d.]+) bar \/ (\d+) psi/)!.slice(1).map(Number));
    const regenerate = async (width: string) => {
      await user.selectOptions(screen.getByLabelText('Tire width (mm)'), width);
      await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
      await screen.findByRole('button', { name: 'Generate checklist' });
      return read();
    };
    const at25 = await regenerate('25');
    const at32 = await regenerate('32');
    for (const i of [0, 1]) {
      expect(at32[i][0]).toBeLessThan(at25[i][0]);
      expect(at32[i][1]).toBeLessThan(at25[i][1]);
    }
  });

  it('weight and tire setup are editable, raise pressures, and Reset clears them and the checklist', async () => {
    const fetchFn = mockChecklist();
    const user = userEvent.setup();
    render(<Harness />);
    const read = () => ['front', 'rear'].map((p) => Number(screen.getByTestId(`pressure-${p}`).textContent!.match(/([\d.]+) bar/)![1]));
    await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
    await screen.findByRole('region', { name: 'Checklist result' });
    const base = read();

    await user.clear(screen.getByLabelText('System weight (kg)'));
    await user.type(screen.getByLabelText('System weight (kg)'), '90');
    await user.selectOptions(screen.getByLabelText('Tire setup'), 'clincher');
    await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
    await screen.findByRole('button', { name: 'Generate checklist' });
    const sent = JSON.parse(fetchFn.mock.calls[1][1].body as string);
    expect(sent).toMatchObject({ systemWeightKg: 90, tireSetup: 'clincher' });
    const heavier = read();
    for (const i of [0, 1]) expect(heavier[i]).toBeGreaterThan(base[i]);

    await user.click(screen.getByRole('button', { name: 'Reset to sample bike' }));
    expect(screen.queryByRole('region', { name: 'Checklist result' })).toBeNull();
    expect(screen.getByLabelText('System weight (kg)')).toHaveValue(75);
    expect(screen.getByLabelText('Tire setup')).toHaveValue('tubeless');
    expect(screen.getByLabelText('Tire width (mm)')).toHaveValue('28');
    expect(screen.getByText(/0 rides logged/)).toBeInTheDocument();
  });

  it('Show all clears an active zone filter', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(hotspot('drivetrain'));
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(within(screen.getByRole('list', { name: 'Components' })).getAllByRole('button')).toHaveLength(8);
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
  });
});

describe('App shell', () => {
  it('exposes Fit Triage and Gear tabs sharing zone selection', async () => {
    const user = userEvent.setup();
    localStorage.setItem(FLEET_STORAGE_KEY, JSON.stringify(addBike(EMPTY_FLEET, { name: 'Tarmac', description: '', bikeType: 'road' })));
    window.location.hash = '#/bike/x';
    render(<FleetProvider><App /></FleetProvider>);
    await user.click(screen.getByRole('tab', { name: 'Gear' }));
    await user.click(hotspot('cockpit'));
    await user.click(screen.getByRole('tab', { name: 'Fit Triage' }));
    expect(hotspot('cockpit')).toHaveAttribute('aria-pressed', 'true');
  });
});
