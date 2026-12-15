import { useState } from 'react';
import type { BikeZone, HealthState } from '@bikefit/shared';
import { RoadBikeDiagram, ZONE_NAMES } from '../components/RoadBikeDiagram';

type ZoneStates = Record<BikeZone, HealthState>;

/** Static fixtures: the demo owns state, the diagram only renders it. */
const SCENARIOS: { title: string; states: ZoneStates; badges?: Partial<Record<BikeZone, number>> }[] = [
  {
    title: 'Mixed (work-order fixture)',
    states: { saddle: 'critical', cockpit: 'warning', drivetrain: 'healthy', wheels_brakes: 'critical' },
    badges: { saddle: 2, wheels_brakes: 1 },
  },
  {
    title: 'All healthy',
    states: { saddle: 'healthy', cockpit: 'healthy', drivetrain: 'healthy', wheels_brakes: 'healthy' },
  },
  {
    title: 'All warning',
    states: { saddle: 'warning', cockpit: 'warning', drivetrain: 'warning', wheels_brakes: 'warning' },
  },
  {
    title: 'All critical',
    states: { saddle: 'critical', cockpit: 'critical', drivetrain: 'critical', wheels_brakes: 'critical' },
    badges: { saddle: 3, cockpit: 1, drivetrain: 4, wheels_brakes: 2 },
  },
];

function Scenario({ title, states, badges }: (typeof SCENARIOS)[number]) {
  const [selected, setSelected] = useState<BikeZone | null>(null);
  return (
    <article className="min-w-0 space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <RoadBikeDiagram
        zoneStates={states}
        selectedZone={selected}
        onSelectZone={setSelected}
        badges={badges}
        labels={{ drivetrain: 'Chain 0.3% stretch', wheels_brakes: 'Pads 1 mm' }}
      />
      <p className="text-sm text-slate-400" aria-live="polite">
        Selected: {selected ? ZONE_NAMES[selected] : 'none'}
      </p>
    </article>
  );
}

export function BikeDiagramDemo() {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {SCENARIOS.map((s) => (
        <Scenario key={s.title} {...s} />
      ))}
    </div>
  );
}
