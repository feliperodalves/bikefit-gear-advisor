import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { BikeZone, HealthState } from '@bikefit/shared';
import { BikeStage3D, type StageMode } from './BikeStage3D';

// Pretend WebGL exists and stub the renderer so only the Canvas host is checked.
vi.mock('@react-three/fiber', () => ({
  Canvas: () => <canvas />,
  useFrame: () => {},
  useThree: () => null,
}));

const ZONES: Record<BikeZone, HealthState> = { saddle: 'healthy', cockpit: 'healthy', drivetrain: 'healthy', wheels_brakes: 'healthy' };

describe('BikeStage3D (WebGL)', () => {
  it('keeps a single persistent <canvas> across mode transitions', () => {
    vi.stubGlobal('WebGLRenderingContext', function WebGLRenderingContext() {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as RenderingContext);
    const props = { theme: 'dark' as const, bikes: [{ id: 'a', name: 'A', bikeType: 'road' as const, health: 'healthy' as const }], selectedBikeId: 'a', onSelectBike: () => {}, onAddBike: () => {}, zoneStates: ZONES, selectedZone: null, onSelectZone: () => {} };
    const { rerender } = render(<BikeStage3D mode="onboarding" {...props} />);
    const first = document.querySelector('canvas');
    for (const mode of ['garage', 'showroom', 'garage'] as StageMode[]) {
      rerender(<BikeStage3D mode={mode} {...props} />);
      expect(document.querySelectorAll('canvas')).toHaveLength(1);
      expect(document.querySelector('canvas')).toBe(first);
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});
