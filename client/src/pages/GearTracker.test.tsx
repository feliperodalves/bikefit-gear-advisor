import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BikeZone } from '@bikefit/shared';
import { openShowroom } from '../test/showroom';

const bar = (id: string) => document.querySelector<HTMLElement>(`[data-component="${id}"]`)!;
const pin = (zone: BikeZone) => document.querySelector<HTMLButtonElement>(`button[data-zone="${zone}"][aria-pressed]`)!;

async function logRide(user: ReturnType<typeof userEvent.setup>, km: string, terrain = 'flat', weather = 'dry') {
  await user.type(screen.getByLabelText('Distance (km)'), km);
  await user.selectOptions(screen.getByLabelText('Terrain'), terrain);
  await user.selectOptions(screen.getByLabelText('Weather'), weather);
  await user.click(screen.getByRole('button', { name: 'Log ride' }));
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  window.location.hash = '';
});

describe('GearTracker (showroom panel)', () => {
  it('sample wear: chain turns amber at 2,500 and rose at 3,500 effective km, pins follow', async () => {
    const user = userEvent.setup();
    openShowroom(['road'], 0, true);
    expect(bar('chain')).toHaveAttribute('data-state', 'healthy');
    expect(pin('wheels_brakes')).toHaveAttribute('data-state', 'warning'); // pads 2,600

    await logRide(user, '200');
    expect(bar('chain')).toHaveAttribute('data-state', 'warning');
    expect(pin('drivetrain')).toHaveAttribute('data-state', 'warning');

    await logRide(user, '1000');
    expect(bar('chain')).toHaveAttribute('data-state', 'critical');
    expect(pin('drivetrain')).toHaveAttribute('data-state', 'critical');
  });

  it('clicking a component selects its zone', async () => {
    const user = userEvent.setup();
    openShowroom(['road']);
    await user.click(bar('brake_pads'));
    expect(pin('wheels_brakes')).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByRole('list', { name: 'Components' })).getAllByRole('button')).toHaveLength(3);
  });

  it('shows cables and bar tape time rules as text', () => {
    openShowroom(['road']);
    expect(screen.getAllByText(/6 months.*12 months.*not tracked/)).toHaveLength(2);
  });

  it('action buttons never wrap', () => {
    openShowroom(['road']);
    for (const name of ['Log ride', 'Load sample wear', 'Reset wear']) expect(screen.getByRole('button', { name })).toHaveClass('whitespace-nowrap');
  });

});
