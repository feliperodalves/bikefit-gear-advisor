import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BikeZone } from '@bikefit/shared';
import { FLEET_STORAGE_KEY, type FleetState } from '../state/fleetStore';
import { mockChecklist, openShowroom } from '../test/showroom';

const stored = (): FleetState => JSON.parse(localStorage.getItem(FLEET_STORAGE_KEY)!);
const pin = (zone: BikeZone) => document.querySelector<HTMLButtonElement>(`button[data-zone="${zone}"][aria-pressed]`)!;
const pressures = () => ['front', 'rear'].map((p) => Number(screen.getByTestId(`pressure-${p}`).textContent!.match(/([\d.]+) bar/)![1]));

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('BikeShowroom', () => {
  it('Road bike: header, bar tape, 25–32 mm widths in 3.5–7.5 bar, road positions', async () => {
    const fetchFn = mockChecklist();
    const user = userEvent.setup();
    openShowroom(['road']);
    expect(screen.getByRole('link', { name: '← Back to Garage' })).toHaveAttribute('href', '#/');
    expect(screen.getByRole('heading', { name: 'Bike 1' })).toBeInTheDocument();
    expect(screen.getByText('Road Bike')).toBeInTheDocument();
    expect(screen.getByText('road desc')).toBeInTheDocument();
    const strip = screen.getByRole('list', { name: 'Component strip' });
    expect(within(strip).getAllByRole('button')).toHaveLength(8);
    expect(within(strip).getByText('Bar tape')).toBeInTheDocument();
    expect(screen.queryByText('Handlebar grips')).toBeNull();

    const width = screen.getByLabelText('Tire width');
    expect(within(width).getAllByRole('option').map((o) => o.textContent)).toEqual(['25 mm', '28 mm', '30 mm', '32 mm']);
    for (const w of ['25', '32']) {
      await user.selectOptions(width, w);
      await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
      await screen.findByRole('region', { name: 'Checklist result' });
      for (const p of pressures()) expect(p >= 3.5 && p <= 7.5).toBe(true);
    }
    expect(JSON.parse(fetchFn.mock.calls[0][1].body as string).bikeType).toBe('road');

    await user.click(screen.getByRole('tab', { name: 'Fit Triage' }));
    expect(within(screen.getByLabelText('Riding position')).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual(['hoods', 'drops', 'climbing']);
  });

  it('MTB: handlebar grips, 56–64 mm widths in 1.2–2.4 bar, MTB positions', async () => {
    const fetchFn = mockChecklist();
    const user = userEvent.setup();
    openShowroom(['mtb']);
    expect(screen.getByText('Mountain Bike')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Component strip' })).getByText('Handlebar grips')).toBeInTheDocument();
    expect(screen.queryByText('Bar tape')).toBeNull();

    const width = screen.getByLabelText('Tire width');
    expect(within(width).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual(['56', '58', '61', '64']);
    expect(within(width).getByRole('option', { name: '2.2" (56 mm)' })).toBeInTheDocument();
    for (const w of ['56', '64']) {
      await user.selectOptions(width, w);
      await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
      await screen.findByRole('region', { name: 'Checklist result' });
      for (const p of pressures()) expect(p >= 1.2 && p <= 2.4).toBe(true);
    }
    expect(JSON.parse(fetchFn.mock.calls[0][1].body as string).bikeType).toBe('mtb');

    await user.click(screen.getByRole('tab', { name: 'Fit Triage' }));
    const pos = screen.getByLabelText('Riding position');
    expect(within(pos).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual(['seated', 'technical_climb', 'descending']);
    expect(within(pos).getByRole('option', { name: 'Attack (descending)' })).toBeInTheDocument();
  });

  it('pin and strip filter the panel, Show all clears it, Reset wear hides the checklist', async () => {
    mockChecklist();
    const user = userEvent.setup();
    openShowroom(['road'], 0, true);
    const components = () => within(screen.getByRole('list', { name: 'Components' })).getAllByRole('button').map((b) => b.dataset.component);

    await user.click(pin('drivetrain'));
    expect(components()).toEqual(['chain', 'cassette', 'chainrings']);
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(components()).toHaveLength(8);
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();

    await user.click(document.querySelector<HTMLButtonElement>('[data-strip="brake_pads"]')!);
    expect(components()).toEqual(['tire_front', 'tire_rear', 'brake_pads']);
    expect(pin('wheels_brakes')).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(pin('wheels_brakes')).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
    await screen.findByRole('region', { name: 'Checklist result' });
    await user.click(screen.getByRole('button', { name: 'Reset wear' }));
    expect(screen.queryByRole('region', { name: 'Checklist result' })).toBeNull();
    expect(stored().bikes[0].gear.baseKm.chain).toBe(0);
  });

  it('weight and tire setup are editable and persisted per bike; ride count is pluralised', async () => {
    const user = userEvent.setup();
    openShowroom(['road']);
    await user.clear(screen.getByLabelText('System weight (kg)'));
    await user.type(screen.getByLabelText('System weight (kg)'), '90');
    await user.selectOptions(screen.getByLabelText('Tire setup'), 'clincher');
    expect(stored().bikes[0].gear).toMatchObject({ systemWeightKg: 90, tireSetup: 'clincher' });

    expect(screen.getByText(/0 rides logged/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Distance (km)'), '50');
    await user.click(screen.getByRole('button', { name: 'Log ride' }));
    expect(screen.getByText(/1 ride logged · 50 km/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Distance (km)'), '20');
    await user.click(screen.getByRole('button', { name: 'Log ride' }));
    expect(screen.getByText(/2 rides logged · 70 km/)).toBeInTheDocument();
  });

  it('Road and MTB bikes keep rides, wear and checklists independent', async () => {
    mockChecklist();
    const user = userEvent.setup();
    const fleet = openShowroom(['road', 'mtb']);
    const [road, mtb] = fleet.bikes;

    await user.type(screen.getByLabelText('Distance (km)'), '300');
    await user.click(screen.getByRole('button', { name: 'Log ride' }));
    await user.click(screen.getByRole('button', { name: 'Generate checklist' }));
    await screen.findByRole('region', { name: 'Checklist result' });

    act(() => {
      window.location.hash = `#/bike/${mtb.id}`;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByText('Mountain Bike')).toBeInTheDocument();
    expect(screen.getByText(/0 rides logged/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Checklist result' })).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Chain wear' })).toHaveAttribute('aria-valuenow', '0');
    await user.click(screen.getByRole('button', { name: 'Load sample wear' }));

    const s = stored();
    const byId = (id: string) => s.bikes.find((b) => b.id === id)!;
    expect(byId(road.id).gear.rides).toHaveLength(1);
    expect(byId(road.id).gear.baseKm.chain).toBe(0);
    expect(byId(mtb.id).gear.rides).toHaveLength(0);
    expect(byId(mtb.id).gear.baseKm.chain).toBe(2300);
  });
});
