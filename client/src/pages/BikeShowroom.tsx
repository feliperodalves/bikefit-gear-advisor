import { useEffect, useState } from 'react';
import { WEAR_THRESHOLDS, type BikeZone, type HealthState } from '@bikefit/shared';
import { BikeStage3D } from '../three/BikeStage3D';
import { useFleet } from '../state/fleetStore';
import type { Theme } from '../state/theme';
import { COMPONENTS, GearTracker, bikeWear, componentName } from './GearTracker';
import { FitTriage, fitZoneStates } from './FitTriage';

const TABS = [
  { id: 'gear', label: 'Equipment & Pre-Ride' },
  { id: 'fit', label: 'Fit Triage' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const worst = (states: Record<BikeZone, HealthState>): HealthState =>
  Object.values(states).includes('critical') ? 'critical' : Object.values(states).includes('warning') ? 'warning' : 'healthy';

/** `#/bike/:id` — 360° turntable, `+` zone pins, 8-component strip and the per-bike panels. */
export function BikeShowroom({ bikeId, theme }: { bikeId: string; theme: Theme }) {
  const fleet = useFleet();
  const [tab, setTab] = useState<TabId>('gear');
  const [selectedZone, setSelectedZone] = useState<BikeZone | null>(null);
  const bike = fleet.bikes.find((b) => b.id === bikeId);
  const { setActiveBike, activeBikeId } = fleet;

  useEffect(() => {
    if (bike && activeBikeId !== bike.id) setActiveBike(bike.id);
    setSelectedZone(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bikeId]);

  if (!bike) {
    return (
      <section aria-label="Bike showroom" className="space-y-3">
        <p>Bike not found.</p>
        <a href="#/" className="inline-flex min-h-11 items-center underline">← Back to Garage</a>
      </section>
    );
  }

  const wear = bikeWear(bike);
  const zoneStates = tab === 'gear' ? wear.zoneStates : fitZoneStates(bike.lastFit);
  const toggleZone = (z: BikeZone) => setSelectedZone(z === selectedZone ? null : z);
  const btn = 'min-h-11 whitespace-nowrap rounded-md border px-3 py-2';

  return (
    <section aria-label="Bike showroom" className="grid gap-6 lg:grid-cols-[1fr_28rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <a href="#/" className={`${btn} inline-flex items-center border-[var(--border-subtle)]`}>← Back to Garage</a>
          <nav aria-label="Switch bike" className="ml-auto flex gap-2">
            {fleet.bikes.map((b, i) => (
              <a
                key={b.id}
                href={`#/bike/${b.id}`}
                aria-label={`Bike ${i + 1}: ${b.name}`}
                aria-current={b.id === bike.id ? 'page' : undefined}
                className={`flex min-h-11 min-w-11 items-center justify-center rounded-full border tabular-nums ${b.id === bike.id ? 'border-[var(--border-active)] text-[var(--accent)]' : 'border-[var(--border-subtle)]'}`}
              >
                {i + 1}
              </a>
            ))}
          </nav>
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-[family-name:var(--font-display)] text-4xl uppercase tracking-wide">{bike.name}</h2>
            <span className="rounded border border-[var(--border-active)] px-2 py-0.5 text-xs uppercase text-[var(--accent)]">
              {bike.bikeType === 'road' ? 'Road Bike' : 'Mountain Bike'}
            </span>
          </div>
          {bike.description && <p className="mt-1 text-sm text-[var(--ink-secondary)]">{bike.description}</p>}
        </div>
        <BikeStage3D
          key={bike.id}
          mode="showroom"
          theme={theme}
          bikes={[{ id: bike.id, name: bike.name, bikeType: bike.bikeType, health: worst(wear.zoneStates) }]}
          selectedBikeId={bike.id}
          onSelectBike={() => {}}
          onAddBike={() => {}}
          zoneStates={zoneStates}
          selectedZone={selectedZone}
          onSelectZone={toggleZone}
          className="min-h-[24rem] lg:h-[55vh]"
        />
        <ul aria-label="Component strip" className="flex gap-2 overflow-x-auto pb-1">
          {COMPONENTS.map((c) => {
            const state = wear.states[c.id];
            return (
              <li key={c.id} className="shrink-0">
                <button
                  type="button"
                  data-strip={c.id}
                  data-state={state}
                  aria-pressed={selectedZone === c.zone}
                  onClick={() => toggleZone(c.zone)}
                  className={`min-h-11 rounded-md border px-3 py-2 text-left ${selectedZone === c.zone ? 'border-[var(--border-active)]' : 'border-[var(--border-subtle)]'}`}
                >
                  <span className="block whitespace-nowrap text-xs uppercase text-[var(--ink-muted)]">{componentName(c.id, bike.bikeType)}</span>
                  <span className="block whitespace-nowrap text-sm tabular-nums" style={{ color: `var(--status-${state})` }}>
                    {Math.round(wear.km[c.id]).toLocaleString('en-US')} / {WEAR_THRESHOLDS[c.id].criticalKm.toLocaleString('en-US')} km
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <aside aria-label="Bike panel" className="min-w-0">
        <div role="tablist" className="mb-4 flex gap-2 border-b border-[var(--border-subtle)]">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-11 whitespace-nowrap px-3 py-2 text-sm font-medium ${tab === t.id ? 'border-b-2 border-[var(--accent)] text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* Panels render only once the route's bike is the fleet's active bike. */}
        {activeBikeId === bike.id && (
          <div role="tabpanel" key={bike.id}>
            {tab === 'gear' ? (
              <GearTracker selectedZone={selectedZone} onSelectZone={setSelectedZone} />
            ) : (
              <FitTriage selectedZone={selectedZone} onSelectZone={setSelectedZone} />
            )}
          </div>
        )}
      </aside>
    </section>
  );
}
