import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { BikeZone, HealthState } from '@bikefit/shared';
import { BikeStage3D, type BikeStage3DProps } from './BikeStage3D';
import type { StageBike } from './GarageScene';

const BIKES: StageBike[] = [
  { id: 'a', name: 'Tarmac SL8 Pro', bikeType: 'road', health: 'healthy' },
  { id: 'b', name: 'Epic Evo Trail', bikeType: 'mtb', health: 'critical' },
];
const ZONES: Record<BikeZone, HealthState> = { saddle: 'healthy', cockpit: 'warning', drivetrain: 'critical', wheels_brakes: 'healthy' };

function setup(over: Partial<BikeStage3DProps> = {}) {
  const props: BikeStage3DProps = {
    mode: 'garage',
    theme: 'dark',
    bikes: BIKES,
    selectedBikeId: null,
    onSelectBike: vi.fn(),
    onAddBike: vi.fn(),
    zoneStates: ZONES,
    selectedZone: null,
    onSelectZone: vi.fn(),
    ...over,
  };
  render(<BikeStage3D {...props} />);
  return props;
}

describe('BikeStage3D (jsdom fallback)', () => {
  it('renders 4 bays with names, worst health and clickable selection / add slots', () => {
    const props = setup({ selectedBikeId: 'a' });
    expect(document.querySelectorAll('canvas')).toHaveLength(0);

    const bay1 = screen.getByRole('button', { name: /BAY 01: Tarmac SL8 Pro/ });
    const bay2 = screen.getByRole('button', { name: /BAY 02: Epic Evo Trail/ });
    expect(bay1).toHaveAttribute('data-state', 'healthy');
    expect(bay1).toHaveAttribute('aria-pressed', 'true');
    expect(bay2).toHaveAttribute('data-state', 'critical');
    expect(bay2).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(bay2);
    expect(props.onSelectBike).toHaveBeenCalledWith('b');

    fireEvent.click(screen.getByRole('button', { name: 'Add bicycle to BAY 03' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add bicycle to BAY 04' }));
    expect(props.onAddBike).toHaveBeenNthCalledWith(1, 2);
    expect(props.onAddBike).toHaveBeenNthCalledWith(2, 3);
  });

  it('renders 4 zone hotspots in showroom with bidirectional selectedZone sync', () => {
    function Harness() {
      const [zone, setZone] = useState<BikeZone | null>('saddle');
      return (
        <>
          <BikeStage3D mode="showroom" theme="dark" bikes={BIKES} selectedBikeId="a" onSelectBike={() => {}} onAddBike={() => {}} zoneStates={ZONES} selectedZone={zone} onSelectZone={setZone} />
          <button type="button" onClick={() => setZone('wheels_brakes')}>external</button>
        </>
      );
    }
    render(<Harness />);
    const pin = (z: BikeZone) => document.querySelector(`button[data-zone="${z}"]`)!;
    for (const z of ['saddle', 'cockpit', 'drivetrain', 'wheels_brakes'] as const) {
      expect(pin(z)).toHaveAttribute('data-state', ZONES[z]);
    }
    expect(pin('saddle')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(pin('drivetrain'));
    expect(pin('drivetrain')).toHaveAttribute('aria-pressed', 'true');
    expect(pin('saddle')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByText('external'));
    expect(pin('wheels_brakes')).toHaveAttribute('aria-pressed', 'true');
    expect(pin('drivetrain')).toHaveAttribute('aria-pressed', 'false');
  });
});
