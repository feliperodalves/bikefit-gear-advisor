import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { BikeZone, HealthState } from '@bikefit/shared';
import {
  HOTSPOT_POSITIONS,
  HOTSPOT_PX,
  RoadBikeDiagram,
  VIEWBOX,
  ZONE_ORDER,
  type RoadBikeDiagramProps,
} from './RoadBikeDiagram';

const MIXED: Record<BikeZone, HealthState> = {
  saddle: 'critical',
  cockpit: 'warning',
  drivetrain: 'healthy',
  wheels_brakes: 'critical',
};

function setup(overrides: Partial<RoadBikeDiagramProps> = {}) {
  const onSelectZone = vi.fn();
  const props: RoadBikeDiagramProps = { zoneStates: MIXED, selectedZone: null, onSelectZone, ...overrides };
  const utils = render(<RoadBikeDiagram {...props} />);
  const hotspot = (zone: BikeZone) => utils.container.querySelector<HTMLButtonElement>(`button[data-zone="${zone}"]`)!;
  return { ...utils, props, onSelectZone, hotspot };
}

describe('RoadBikeDiagram', () => {
  it.each(ZONE_ORDER)('clicking the %s hotspot calls onSelectZone with that zone', async (zone) => {
    const user = userEvent.setup();
    const { onSelectZone, hotspot } = setup();
    await user.click(hotspot(zone));
    expect(onSelectZone).toHaveBeenCalledTimes(1);
    expect(onSelectZone).toHaveBeenCalledWith(zone);
  });

  it('is controlled: changing selectedZone highlights that zone and un-highlights the others', () => {
    const { rerender, props, hotspot } = setup({ selectedZone: 'saddle' });
    const assertOnly = (sel: BikeZone) => {
      for (const zone of ZONE_ORDER) {
        const on = zone === sel;
        expect(hotspot(zone)).toHaveAttribute('aria-pressed', String(on));
        expect(hotspot(zone)).toHaveAttribute('data-selected', String(on));
        expect(hotspot(zone).classList.contains('ring-white')).toBe(on);
      }
    };
    assertOnly('saddle');
    rerender(<RoadBikeDiagram {...props} selectedZone="drivetrain" />);
    assertOnly('drivetrain');
    rerender(<RoadBikeDiagram {...props} selectedZone={null} />);
    for (const zone of ZONE_ORDER) expect(hotspot(zone)).toHaveAttribute('aria-pressed', 'false');
  });

  it('does not change selection on its own when clicked (parent owns state)', async () => {
    const user = userEvent.setup();
    const { hotspot } = setup({ selectedZone: 'saddle' });
    await user.click(hotspot('cockpit'));
    expect(hotspot('saddle')).toHaveAttribute('aria-pressed', 'true');
    expect(hotspot('cockpit')).toHaveAttribute('aria-pressed', 'false');
  });

  it('renders state classes, icons/text and accessible names for the mixed fixture', () => {
    const { hotspot } = setup();
    const expected: Record<BikeZone, [string, string, string]> = {
      saddle: ['Saddle: Critical', 'bg-rose-500', 'Critical'],
      cockpit: ['Cockpit: Warning', 'bg-amber-400', 'Warning'],
      drivetrain: ['Drivetrain: Healthy', 'bg-emerald-500', 'Healthy'],
      wheels_brakes: ['Wheels & brakes: Critical', 'bg-rose-500', 'Critical'],
    };
    for (const zone of ZONE_ORDER) {
      const [name, cls, text] = expected[zone];
      const btn = screen.getByRole('button', { name });
      expect(btn).toBe(hotspot(zone));
      expect(btn).toHaveClass(cls);
      expect(btn).toHaveAttribute('data-state', MIXED[zone]);
      // Not colour alone: an icon inside the hotspot and a text label in the legend.
      expect(btn.querySelector('svg.lucide')).not.toBeNull();
      expect(screen.getByTestId(`legend-${zone}`)).toHaveTextContent(text);
    }
    // Hotspot colour classes from other states must not leak in.
    expect(hotspot('drivetrain').className).not.toMatch(/rose|amber/);
  });

  it('renders optional labels and badges', () => {
    setup({ labels: { drivetrain: 'Chain worn' }, badges: { saddle: 3 } });
    expect(screen.getByTestId('legend-drivetrain')).toHaveTextContent('Chain worn');
    expect(screen.getByTestId('legend-saddle')).toHaveTextContent('3');
  });

  it('supports keyboard: Tab order follows zones, Enter and Space select', async () => {
    const user = userEvent.setup();
    const { onSelectZone, hotspot } = setup();
    for (const zone of ZONE_ORDER) {
      await user.tab();
      expect(hotspot(zone)).toHaveFocus();
    }
    await user.keyboard('{Enter}');
    expect(onSelectZone).toHaveBeenLastCalledWith('wheels_brakes');
    await user.tab({ shift: true });
    expect(hotspot('drivetrain')).toHaveFocus();
    await user.keyboard(' ');
    expect(onSelectZone).toHaveBeenLastCalledWith('drivetrain');
    expect(onSelectZone).toHaveBeenCalledTimes(2);
  });

  describe('fits a 360px viewport', () => {
    // jsdom has no layout engine, so we verify (a) nothing has a fixed width
    // that could overflow and (b) the geometry maths at 360px.
    it('uses a fluid, viewBox-scaled SVG with no fixed pixel widths', () => {
      const { container } = setup();
      const svg = container.querySelector('svg[viewBox]')!;
      expect(svg).toHaveAttribute('viewBox', `0 0 ${VIEWBOX.width} ${VIEWBOX.height}`);
      expect(svg).not.toHaveAttribute('width');
      expect(svg).toHaveClass('w-full', 'h-full');
      const root = screen.getByTestId('road-bike-diagram');
      expect(root).toHaveClass('w-full', 'max-w-2xl', 'min-w-0');
      for (const el of container.querySelectorAll<HTMLElement>('[style]')) {
        expect(el.style.width).toBe('');
        expect(el.style.left === '' || el.style.left.endsWith('%')).toBe(true);
      }
    });

    it('keeps every 44px hotspot inside the drawing and non-overlapping at 360px', () => {
      // App shell p-4 (16px x2) + diagram p-3 (12px x2) at a 360px viewport.
      const width = 360 - 32 - 24;
      const scale = width / VIEWBOX.width;
      const height = VIEWBOX.height * scale;
      const half = HOTSPOT_PX / 2;
      const pts = ZONE_ORDER.map((z) => ({ x: HOTSPOT_POSITIONS[z].x * scale, y: HOTSPOT_POSITIONS[z].y * scale }));
      for (const p of pts) {
        expect(p.x - half).toBeGreaterThanOrEqual(0);
        expect(p.x + half).toBeLessThanOrEqual(width);
        expect(p.y - half).toBeGreaterThanOrEqual(0);
        expect(p.y + half).toBeLessThanOrEqual(height);
      }
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++)
          expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThanOrEqual(HOTSPOT_PX);
    });

    it('hotspots use the h-11/w-11 (44px) tap target class', () => {
      const { hotspot } = setup();
      for (const zone of ZONE_ORDER) expect(hotspot(zone)).toHaveClass('h-11', 'w-11');
    });
  });
});
