import { useState, type FormEvent } from 'react';
import {
  MTB_TIRE_WIDTH_LABELS,
  MtbTireWidthSchema,
  PreRaceRequestSchema,
  PreRaceResponseSchema,
  READINESS_MARGIN,
  RoadTireWidthSchema,
  WEAR_THRESHOLDS,
  componentState,
  type BikeType,
  type BikeZone,
  type ChecklistTask,
  type HealthState,
  type PreRaceResponse,
  type RideConditions,
  type ThresholdComponent,
} from '@bikefit/shared';
import { STATE_STYLES, ZONE_NAMES, ZONE_ORDER } from '../components/RoadBikeDiagram';
import { bikeEffectiveKm, useFleet, type BikeRecord, type GearState } from '../state/fleetStore';

export const COMPONENTS: { id: ThresholdComponent; name: string; zone: BikeZone; action: string; timeRule?: string }[] = [
  { id: 'chain', name: 'Chain', zone: 'drivetrain', action: 'Measure with chain checker: replace at 0.5% elongation to protect cassette and chainrings.' },
  { id: 'cassette', name: 'Cassette', zone: 'drivetrain', action: 'Inspect for shark-tooth profile or skipping under load; typically lasts 2–3 chains.' },
  { id: 'chainrings', name: 'Chainrings', zone: 'drivetrain', action: 'Inspect large ring teeth for asymmetric hooking; check chainring bolt torque.' },
  { id: 'tire_front', name: 'Front tire', zone: 'wheels_brakes', action: 'Check tread wear indicators, sidewall cuts, and sealant refresh (every 3–4 months if tubeless).' },
  { id: 'tire_rear', name: 'Rear tire', zone: 'wheels_brakes', action: 'Check tread wear indicators, squared-off profile, sidewall cuts, and sealant refresh (every 3–4 months if tubeless).' },
  { id: 'brake_pads', name: 'Disc brake pads', zone: 'wheels_brakes', action: 'Minimum pad material 1.0 mm (excluding backing plate); rotor min 1.5 mm.' },
  { id: 'cables', name: 'Cables & bleed', zone: 'cockpit', action: 'Check shifting crispness, cable fraying near the hood, or spongy lever feel.', timeRule: 'Also due at 6 months (warning) / 12 months (critical); time is not tracked in v1.' },
  { id: 'bar_tape', name: 'Bar tape', zone: 'cockpit', action: 'Inspect for tears, loss of grip, and sweat corrosion under tape on aluminium bars.', timeRule: 'Also due at 6 months (warning) / 12 months (critical); time is not tracked in v1.' },
];

export const componentName = (id: ThresholdComponent, bikeType: BikeType) =>
  id === 'bar_tape' && bikeType === 'mtb' ? 'Handlebar grips' : COMPONENTS.find((c) => c.id === id)!.name;

const RANK: Record<HealthState, number> = { healthy: 0, warning: 1, critical: 2 };
const BAR: Record<HealthState, string> = { healthy: 'bg-[var(--status-healthy)]', warning: 'bg-[var(--status-warning)]', critical: 'bg-[var(--status-critical)]' };

/** Effective km, per-component state and worst-per-zone state for one bike. */
export function bikeWear(bike: BikeRecord) {
  const km = bikeEffectiveKm(bike);
  const states = Object.fromEntries(COMPONENTS.map((c) => [c.id, componentState(c.id, km[c.id])])) as Record<ThresholdComponent, HealthState>;
  const zoneStates = Object.fromEntries(
    ZONE_ORDER.map((z) => [
      z,
      COMPONENTS.filter((c) => c.zone === z).reduce<HealthState>((w, c) => (RANK[states[c.id]] > RANK[w] ? states[c.id] : w), 'healthy'),
    ]),
  ) as Record<BikeZone, HealthState>;
  return { km, states, zoneStates };
}

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'done'; result: PreRaceResponse };

const field = 'mt-1 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-cta-secondary)] px-2 py-1.5 text-[var(--ink-primary)]';

export interface GearTrackerProps {
  selectedZone: BikeZone | null;
  onSelectZone: (zone: BikeZone | null) => void;
}

/** Equipment & Pre-Ride Copilot for the fleet's active bike. */
export function GearTracker({ selectedZone, onSelectZone }: GearTrackerProps) {
  const fleet = useFleet();
  const [ride, setRide] = useState({ distanceKm: '', terrain: 'flat', weather: 'dry' });
  const [event, setEvent] = useState({ distanceKm: '160', elevationGainM: '2500', expectedWeather: 'wet' });
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const bike = fleet.bikes.find((b) => b.id === fleet.activeBikeId);
  if (!bike) return null;
  const gear = bike.gear;

  const { km, states } = bikeWear(bike);
  const visible = COMPONENTS.filter((c) => !selectedZone || c.zone === selectedZone);
  const widths =
    bike.bikeType === 'mtb'
      ? MtbTireWidthSchema.options.map((o) => ({ value: o.value, label: MTB_TIRE_WIDTH_LABELS[o.value] }))
      : RoadTireWidthSchema.options.map((o) => ({ value: o.value, label: `${o.value} mm` }));

  function logRide(e: FormEvent) {
    e.preventDefault();
    const distanceKm = Number(ride.distanceKm);
    if (!(distanceKm > 0)) return;
    fleet.logBikeRide(bike!.id, { distanceKm, terrain: ride.terrain as RideConditions['terrain'], weather: ride.weather as RideConditions['weather'] });
    setRide({ ...ride, distanceKm: '' });
  }

  async function generate(e: FormEvent) {
    e.preventDefault();
    const parsed = PreRaceRequestSchema.safeParse({
      bikeType: bike!.bikeType,
      components: km,
      systemWeightKg: gear.systemWeightKg,
      tireWidthMm: gear.tireWidthMm,
      tireSetup: gear.tireSetup,
      event: { distanceKm: Number(event.distanceKm), elevationGainM: Number(event.elevationGainM), expectedWeather: event.expectedWeather },
    });
    if (!parsed.success) {
      setStatus({ kind: 'error', message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
      return;
    }
    setStatus({ kind: 'loading' });
    let res: Response;
    try {
      res = await fetch('/api/pre-race-checklist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
    } catch {
      setStatus({ kind: 'error', message: 'API unreachable. Check that the server is running and try again.' });
      return;
    }
    const body = PreRaceResponseSchema.safeParse(res.ok ? await res.json().catch(() => null) : null);
    setStatus(body.success ? { kind: 'done', result: body.data } : { kind: 'error', message: `Checklist failed (HTTP ${res.status}). Please try again.` });
  }

  const result = status.kind === 'done' ? status.result : null;
  const taskList = (label: string, tasks: ChecklistTask[]) => (
    <section aria-label={label}>
      <h3 className="font-semibold">{label}</h3>
      <ul className="mt-1 space-y-1 text-sm">
        {tasks.map((t) => (
          <li key={t.id} className={t.status === 'fail' ? 'text-[var(--status-critical)]' : t.status === 'pass' ? 'text-[var(--status-healthy)]' : 'text-[var(--ink-primary)]'}>
            <span className="font-medium">[{t.status.toUpperCase()}] {t.title}</span> <span className="text-[var(--ink-muted)]">— {t.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
  const btn = 'min-h-11 whitespace-nowrap rounded-md px-3 py-2';

  return (
    <div className="min-w-0 space-y-4">
      <form onSubmit={logRide} aria-label="Log ride" className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm sm:grid-cols-3">
        <label className="block">
          Distance (km)
          <input type="number" min="0" step="any" className={field} value={ride.distanceKm} onChange={(e) => setRide({ ...ride, distanceKm: e.target.value })} />
        </label>
        <label className="block">
          Terrain
          <select className={field} value={ride.terrain} onChange={(e) => setRide({ ...ride, terrain: e.target.value })}>
            <option value="flat">Flat</option>
            <option value="hilly">Hilly</option>
          </select>
        </label>
        <label className="block">
          Weather
          <select className={field} value={ride.weather} onChange={(e) => setRide({ ...ride, weather: e.target.value })}>
            <option value="dry">Dry</option>
            <option value="wet">Wet</option>
          </select>
        </label>
        <div className="col-span-full flex flex-wrap items-center gap-2">
          <button type="submit" className={`${btn} bg-[var(--accent)] font-semibold text-[var(--accent-ink)]`}>Log ride</button>
          <button type="button" onClick={() => fleet.loadSampleWear(bike.id)} className={`${btn} border border-[var(--border-subtle)]`}>
            Load sample wear
          </button>
          <button
            type="button"
            onClick={() => {
              fleet.resetBikeWear(bike.id);
              setStatus({ kind: 'idle' });
            }}
            className={`${btn} border border-[var(--border-subtle)]`}
          >
            Reset wear
          </button>
          <p className="text-[var(--ink-muted)] tabular-nums">
            {gear.rides.length} {gear.rides.length === 1 ? 'ride' : 'rides'} logged · {gear.rides.reduce((s, r) => s + r.distanceKm, 0)} km
          </p>
        </div>
      </form>

      {selectedZone && (
        <p className="text-xs text-[var(--ink-muted)]">
          Showing {ZONE_NAMES[selectedZone]} components.{' '}
          <button type="button" onClick={() => onSelectZone(null)} className="min-h-11 whitespace-nowrap text-[var(--ink-secondary)] underline">
            Show all
          </button>
        </p>
      )}
      <ul aria-label="Components" className="space-y-3">
        {visible.map((c) => {
          const { warningKm, criticalKm } = WEAR_THRESHOLDS[c.id];
          const state = states[c.id];
          const name = componentName(c.id, bike.bikeType);
          return (
            <li key={c.id}>
              <button
                type="button"
                data-component={c.id}
                data-state={state}
                onClick={() => onSelectZone(c.zone)}
                className={`w-full rounded-lg border bg-[var(--bg-surface)] p-3 text-left ${selectedZone === c.zone ? 'border-[var(--border-active)]' : 'border-[var(--border-subtle)]'}`}
              >
                <span className="flex justify-between text-sm">
                  <span className="font-semibold">{name}</span>
                  <span className="tabular-nums" style={{ color: `var(--status-${state})` }}>
                    {Math.round(km[c.id]).toLocaleString('en-US')} / {criticalKm.toLocaleString('en-US')} km · {STATE_STYLES[state].label}
                  </span>
                </span>
                <span
                  role="progressbar"
                  aria-label={`${name} wear`}
                  aria-valuemin={0}
                  aria-valuemax={criticalKm}
                  aria-valuenow={Math.round(km[c.id])}
                  className="relative mt-2 block h-2 rounded bg-[var(--bg-elevated)]"
                >
                  <span className={`block h-2 rounded ${BAR[state]}`} style={{ width: `${Math.min(100, (km[c.id] / criticalKm) * 100)}%` }} />
                  <span aria-hidden="true" className="absolute -top-1 h-4 w-0.5 bg-[var(--ink-primary)]" style={{ left: `${(warningKm / criticalKm) * 100}%` }} />
                </span>
                <span className="mt-2 block text-xs text-[var(--ink-muted)]">{c.action}</span>
                {c.timeRule && <span className="block text-xs italic text-[var(--ink-muted)]">{c.timeRule}</span>}
              </button>
            </li>
          );
        })}
      </ul>

      <form onSubmit={generate} aria-label="Pre-race checklist" className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm sm:grid-cols-3">
        <label className="block">
          Event distance (km)
          <input type="number" className={field} value={event.distanceKm} onChange={(e) => setEvent({ ...event, distanceKm: e.target.value })} />
        </label>
        <label className="block">
          Elevation gain (m)
          <input type="number" className={field} value={event.elevationGainM} onChange={(e) => setEvent({ ...event, elevationGainM: e.target.value })} />
        </label>
        <label className="block">
          Expected weather
          <select className={field} value={event.expectedWeather} onChange={(e) => setEvent({ ...event, expectedWeather: e.target.value })}>
            <option value="dry">Dry</option>
            <option value="wet">Wet</option>
          </select>
        </label>
        <label className="block">
          Tire width
          <select
            className={field}
            value={gear.tireWidthMm}
            onChange={(e) => fleet.updateBikeSetup(bike.id, { tireWidthMm: Number(e.target.value) as GearState['tireWidthMm'] })}
          >
            {widths.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          System weight (kg)
          <input
            type="number"
            min="1"
            max="250"
            step="any"
            className={field}
            value={gear.systemWeightKg}
            onChange={(e) => fleet.updateBikeSetup(bike.id, { systemWeightKg: Number(e.target.value) })}
          />
        </label>
        <label className="block">
          Tire setup
          <select className={field} value={gear.tireSetup} onChange={(e) => fleet.updateBikeSetup(bike.id, { tireSetup: e.target.value as GearState['tireSetup'] })}>
            <option value="tubeless">Tubeless</option>
            <option value="clincher">Clincher</option>
          </select>
        </label>
        <div className="col-span-full">
          <button type="submit" disabled={status.kind === 'loading'} className={`${btn} bg-[var(--accent)] font-semibold text-[var(--accent-ink)] disabled:opacity-50`}>
            {status.kind === 'loading' ? 'Generating…' : 'Generate checklist'}
          </button>
        </div>
        {status.kind === 'error' && (
          <p role="alert" className="col-span-full text-[var(--status-critical)]">
            {status.message}
          </p>
        )}
      </form>

      {result && (
        <section aria-label="Checklist result" className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className={`font-semibold ${result.ready ? 'text-[var(--status-healthy)]' : 'text-[var(--status-critical)]'}`}>
            {result.ready ? 'Ready to race' : `Not ready: fix blockers (wear must stay < ${READINESS_MARGIN * 100}% of critical)`}
          </p>
          {taskList('Safety-critical blockers', result.safetyBlockers)}
          {taskList('Drivetrain', result.drivetrainTasks)}
          <section aria-label="Tire pressure">
            <h3 className="font-semibold">Tire pressure</h3>
            <p data-testid="pressure-front" className="text-sm tabular-nums">
              Front: {result.tirePressure.front.bar.toFixed(2)} bar / {result.tirePressure.front.psi.toFixed(0)} psi
            </p>
            <p data-testid="pressure-rear" className="text-sm tabular-nums">
              Rear: {result.tirePressure.rear.bar.toFixed(2)} bar / {result.tirePressure.rear.psi.toFixed(0)} psi
            </p>
          </section>
        </section>
      )}
    </div>
  );
}
