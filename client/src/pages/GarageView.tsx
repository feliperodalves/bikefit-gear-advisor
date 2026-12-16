import { useState } from 'react';
import { WEAR_THRESHOLDS, componentState, type BikeZone, type HealthState, type ThresholdComponent } from '@bikefit/shared';
import { BikeStage3D } from '../three/BikeStage3D';
import { bayLabel } from '../three/GarageScene';
import { MAX_BIKES, bikeEffectiveKm, useFleet, type BikeRecord } from '../state/fleetStore';
import type { Theme } from '../state/theme';

const NO_ZONES: Record<BikeZone, HealthState> = { saddle: 'healthy', cockpit: 'healthy', drivetrain: 'healthy', wheels_brakes: 'healthy' };

function healthCounts(bike: BikeRecord): Record<HealthState, number> {
  const km = bikeEffectiveKm(bike);
  const counts = { healthy: 0, warning: 0, critical: 0 };
  for (const c of Object.keys(WEAR_THRESHOLDS) as ThresholdComponent[]) counts[componentState(c, km[c])]++;
  return counts;
}

const worst = (counts: Record<HealthState, number>): HealthState => (counts.critical ? 'critical' : counts.warning ? 'warning' : 'healthy');

function Inspector({ bike, bay }: { bike: BikeRecord; bay: number }) {
  const { updateBikeMeta, removeBike } = useFleet();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(bike.name);
  const [description, setDescription] = useState(bike.description);
  const counts = healthCounts(bike);
  const field = 'mt-1 min-h-11 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-cta-secondary)] px-3 py-2';
  const btn = 'min-h-11 rounded-md border border-[var(--border-subtle)] px-3 py-2';

  return (
    <aside aria-label="Garage inspector" className="flex flex-col gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 backdrop-blur">
      <p className="font-[family-name:var(--font-display)] text-sm text-[var(--ink-muted)]">{bayLabel(bay)}</p>
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            updateBikeMeta(bike.id, { name: name.trim(), description: description.trim() });
            setEditing(false);
          }}
        >
          <label className="text-sm">
            Bicycle name
            <input value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <label className="text-sm">
            Description
            <textarea value={description} maxLength={160} rows={2} onChange={(e) => setDescription(e.target.value)} className={field} />
          </label>
          <div className="flex gap-2">
            <button type="submit" className={btn}>Save</button>
            <button type="button" className={btn} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-3xl uppercase">{bike.name}</h2>
            <span className="rounded border border-[var(--border-active)] px-2 py-0.5 text-xs uppercase text-[var(--accent)]">
              {bike.bikeType === 'road' ? 'Road' : 'MTB'}
            </span>
          </div>
          {bike.description && <p className="text-sm text-[var(--ink-secondary)]">{bike.description}</p>}
          <button type="button" className={btn} onClick={() => setEditing(true)}>Edit name / description</button>
        </>
      )}
      <dl aria-label="Component health" className="grid grid-cols-3 gap-2 text-center tabular-nums">
        {(['healthy', 'warning', 'critical'] as const).map((s) => (
          <div key={s} className="rounded-md border border-[var(--border-subtle)] p-2">
            <dt className="text-xs uppercase text-[var(--ink-muted)]">{s}</dt>
            <dd className="text-xl" style={{ color: `var(--status-${s})` }}>{counts[s]}</dd>
          </div>
        ))}
      </dl>
      {confirming ? (
        <div role="alertdialog" aria-label="Confirm delete" className="flex flex-col gap-2">
          <p className="text-sm">Delete {bike.name}? This frees {bayLabel(bay)}.</p>
          <div className="flex gap-2">
            <button type="button" className={`${btn} text-[var(--status-critical)]`} onClick={() => removeBike(bike.id)}>Confirm delete</button>
            <button type="button" className={btn} onClick={() => setConfirming(false)}>Keep bike</button>
          </div>
        </div>
      ) : (
        <button type="button" className={`${btn} text-[var(--status-critical)]`} onClick={() => setConfirming(true)}>Delete bike</button>
      )}
      <a href={`#/bike/${bike.id}`} className="flex min-h-11 items-center justify-center rounded-md bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-ink)]">
        Enter 3D Showroom →
      </a>
    </aside>
  );
}

export function GarageView({ theme, onAddBike }: { theme: Theme; onAddBike: () => void }) {
  const { bikes, activeBikeId, setActiveBike } = useFleet();
  const full = bikes.length >= MAX_BIKES;
  const selectedIndex = Math.max(0, bikes.findIndex((b) => b.id === activeBikeId));
  const selected = bikes[selectedIndex];
  const stageBikes = bikes.map((b) => ({ id: b.id, name: b.name, bikeType: b.bikeType, health: worst(healthCounts(b)) }));

  return (
    <section aria-label="Garage" className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-2xl uppercase tracking-wide tabular-nums">
            Garage · {bikes.length} / {MAX_BIKES} bays occupied
          </h2>
          <div className="ml-auto flex items-center gap-2">
            {full && <span className="rounded border border-[var(--border-subtle)] px-2 py-1 text-xs text-[var(--ink-muted)]">Garage full (4/4)</span>}
            <button type="button" disabled={full} onClick={onAddBike} className="min-h-11 rounded-md bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-ink)] disabled:opacity-40">
              + Add Bicycle
            </button>
          </div>
        </div>
        <nav aria-label="Bay quick select" className="flex gap-2">
          {Array.from({ length: MAX_BIKES }, (_, i) => (
            <button
              key={i}
              type="button"
              disabled={!bikes[i]}
              aria-pressed={i === selectedIndex}
              aria-label={`Bay ${String(i + 1).padStart(2, '0')}${bikes[i] ? '' : ' (available)'}`}
              onClick={() => setActiveBike(bikes[i].id)}
              className={`min-h-11 min-w-11 rounded-full border tabular-nums disabled:opacity-40 ${i === selectedIndex ? 'border-[var(--border-active)] text-[var(--accent)]' : 'border-[var(--border-subtle)]'}`}
            >
              {String(i + 1).padStart(2, '0')}
            </button>
          ))}
        </nav>
        <BikeStage3D
          mode="garage"
          theme={theme}
          bikes={stageBikes}
          selectedBikeId={selected?.id ?? null}
          onSelectBike={setActiveBike}
          onAddBike={onAddBike}
          zoneStates={NO_ZONES}
          selectedZone={null}
          onSelectZone={() => {}}
          className="min-h-[24rem] lg:h-[60vh]"
        />
      </div>
      {selected && <Inspector key={selected.id} bike={selected} bay={selectedIndex} />}
    </section>
  );
}
