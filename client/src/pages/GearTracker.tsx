import { useEffect, useState, type FormEvent } from 'react';
import {
  PreRaceRequestSchema,
  PreRaceResponseSchema,
  READINESS_MARGIN,
  TireWidthSchema,
  WEAR_THRESHOLDS,
  componentState,
  computeEffectiveKm,
  type BikeZone,
  type ChecklistTask,
  type HealthState,
  type PreRaceResponse,
  type RideConditions,
  type ThresholdComponent,
  type TireWidth,
} from '@bikefit/shared';
import { RoadBikeDiagram, STATE_STYLES, ZONE_NAMES, ZONE_ORDER } from '../components/RoadBikeDiagram';

export const STORAGE_KEY = 'bikefit.gear.v1';

export interface GearState {
  /** Effective km already on each component before the logged rides. */
  baseKm: Record<ThresholdComponent, number>;
  rides: RideConditions[];
  systemWeightKg: number;
  tireWidthMm: TireWidth;
  tireSetup: 'tubeless' | 'clincher';
}

/** 11s road bike, 75 kg system, 28 mm tubeless, partially worn. */
export const SEED: GearState = {
  baseKm: { chain: 2300, cassette: 6200, chainrings: 9000, tire_front: 3100, tire_rear: 3300, brake_pads: 2600, cables: 3600, bar_tape: 4300 },
  rides: [],
  systemWeightKg: 75,
  tireWidthMm: 28,
  tireSetup: 'tubeless',
};

const COMPONENTS: { id: ThresholdComponent; name: string; zone: BikeZone; action: string; timeRule?: string }[] = [
  { id: 'chain', name: 'Chain (11s)', zone: 'drivetrain', action: 'Measure with chain checker: replace at 0.5% elongation to protect cassette and chainrings.' },
  { id: 'cassette', name: 'Cassette', zone: 'drivetrain', action: 'Inspect for shark-tooth profile or skipping under load; typically lasts 2–3 chains.' },
  { id: 'chainrings', name: 'Chainrings', zone: 'drivetrain', action: 'Inspect large ring teeth for asymmetric hooking; check chainring bolt torque.' },
  { id: 'tire_front', name: 'Front tire', zone: 'wheels_brakes', action: 'Check tread wear indicators, sidewall cuts, and sealant refresh (every 3–4 months if tubeless).' },
  { id: 'tire_rear', name: 'Rear tire', zone: 'wheels_brakes', action: 'Check tread wear indicators, squared-off profile, sidewall cuts, and sealant refresh (every 3–4 months if tubeless).' },
  { id: 'brake_pads', name: 'Disc brake pads', zone: 'wheels_brakes', action: 'Minimum pad material 1.0 mm (excluding backing plate); rotor min 1.5 mm.' },
  { id: 'cables', name: 'Cables & hydraulic bleed', zone: 'cockpit', action: 'Check shifting crispness, cable fraying near the hood, or spongy lever feel.', timeRule: 'Also due at 6 months (warning) / 12 months (critical); time is not tracked in v1.' },
  { id: 'bar_tape', name: 'Bar tape', zone: 'cockpit', action: 'Inspect for tears, loss of grip, and sweat corrosion under tape on aluminium bars.', timeRule: 'Also due at 6 months (warning) / 12 months (critical); time is not tracked in v1.' },
];

const RANK: Record<HealthState, number> = { healthy: 0, warning: 1, critical: 2 };
const BAR: Record<HealthState, string> = { healthy: 'bg-emerald-500', warning: 'bg-amber-400', critical: 'bg-rose-500' };

/** Base km plus every logged ride, via the shared calculator. */
export function totalEffectiveKm(state: GearState): Record<ThresholdComponent, number> {
  const totals = { ...state.baseKm };
  for (const ride of state.rides) {
    const add = computeEffectiveKm(ride);
    for (const c of COMPONENTS) totals[c.id] += add[c.id];
  }
  return totals;
}

function load(): GearState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as GearState;
  } catch {
    // corrupt storage falls back to the seed
  }
  return SEED;
}

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'done'; result: PreRaceResponse };

const field = 'mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-100';

export interface GearTrackerProps {
  selectedZone: BikeZone | null;
  onSelectZone: (zone: BikeZone | null) => void;
}

export function GearTracker({ selectedZone, onSelectZone }: GearTrackerProps) {
  const [gear, setGear] = useState<GearState>(load);
  const [ride, setRide] = useState({ distanceKm: '', terrain: 'flat', weather: 'dry' });
  const [event, setEvent] = useState({ distanceKm: '160', elevationGainM: '2500', expectedWeather: 'wet' });
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(gear)), [gear]);

  const km = totalEffectiveKm(gear);
  const states = Object.fromEntries(COMPONENTS.map((c) => [c.id, componentState(c.id, km[c.id])])) as Record<ThresholdComponent, HealthState>;
  const zoneStates = Object.fromEntries(
    ZONE_ORDER.map((z) => [
      z,
      COMPONENTS.filter((c) => c.zone === z).reduce<HealthState>((w, c) => (RANK[states[c.id]] > RANK[w] ? states[c.id] : w), 'healthy'),
    ]),
  ) as Record<BikeZone, HealthState>;
  const visible = COMPONENTS.filter((c) => !selectedZone || c.zone === selectedZone);

  function logRide(e: FormEvent) {
    e.preventDefault();
    const distanceKm = Number(ride.distanceKm);
    if (!(distanceKm > 0)) return;
    setGear({ ...gear, rides: [...gear.rides, { distanceKm, terrain: ride.terrain as RideConditions['terrain'], weather: ride.weather as RideConditions['weather'] }] });
    setRide({ ...ride, distanceKm: '' });
  }

  async function generate(e: FormEvent) {
    e.preventDefault();
    const parsed = PreRaceRequestSchema.safeParse({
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
          <li key={t.id} className={t.status === 'fail' ? 'text-rose-400' : t.status === 'pass' ? 'text-emerald-400' : 'text-slate-200'}>
            <span className="font-medium">[{t.status.toUpperCase()}] {t.title}</span> <span className="text-slate-400">— {t.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <form onSubmit={logRide} aria-label="Log ride" className="grid grid-cols-2 gap-3 rounded-xl bg-slate-900 p-4 text-sm sm:grid-cols-3">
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
            <button type="submit" className="whitespace-nowrap rounded-md bg-emerald-500 px-3 py-2 font-semibold text-emerald-950">Log ride</button>
            <button
              type="button"
              onClick={() => {
                setGear(SEED);
                setStatus({ kind: 'idle' });
              }}
              className="whitespace-nowrap rounded-md border border-slate-600 px-3 py-2"
            >
              Reset to sample bike
            </button>
            <p className="text-slate-400">
              {gear.rides.length} {gear.rides.length === 1 ? 'ride' : 'rides'} logged · {gear.rides.reduce((s, r) => s + r.distanceKm, 0)} km
            </p>
          </div>
        </form>

        <ul aria-label="Components" className="space-y-3">
          {visible.map((c) => {
            const { warningKm, criticalKm } = WEAR_THRESHOLDS[c.id];
            const state = states[c.id];
            return (
              <li key={c.id}>
                <button
                  type="button"
                  data-component={c.id}
                  data-state={state}
                  onClick={() => onSelectZone(c.zone)}
                  className={`w-full rounded-lg border bg-slate-900 p-3 text-left ${selectedZone === c.zone ? 'border-amber-400' : 'border-slate-700'}`}
                >
                  <span className="flex justify-between text-sm">
                    <span className="font-semibold">{c.name}</span>
                    <span className={STATE_STYLES[state].text}>
                      {Math.round(km[c.id]).toLocaleString('en-US')} / {criticalKm.toLocaleString('en-US')} km · {STATE_STYLES[state].label}
                    </span>
                  </span>
                  <span
                    role="progressbar"
                    aria-label={`${c.name} wear`}
                    aria-valuemin={0}
                    aria-valuemax={criticalKm}
                    aria-valuenow={Math.round(km[c.id])}
                    className="relative mt-2 block h-2 rounded bg-slate-800"
                  >
                    <span className={`block h-2 rounded ${BAR[state]}`} style={{ width: `${Math.min(100, (km[c.id] / criticalKm) * 100)}%` }} />
                    <span aria-hidden="true" className="absolute -top-1 h-4 w-0.5 bg-white" style={{ left: `${(warningKm / criticalKm) * 100}%` }} />
                  </span>
                  <span className="mt-2 block text-xs text-slate-400">{c.action}</span>
                  {c.timeRule && <span className="block text-xs italic text-slate-500">{c.timeRule}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="min-w-0 space-y-4">
        <RoadBikeDiagram zoneStates={zoneStates} selectedZone={selectedZone} onSelectZone={(z) => onSelectZone(z === selectedZone ? null : z)} />

        <form onSubmit={generate} aria-label="Pre-race checklist" className="grid grid-cols-2 gap-3 rounded-xl bg-slate-900 p-4 text-sm sm:grid-cols-3">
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
            Tire width (mm)
            <select
              className={field}
              value={gear.tireWidthMm}
              onChange={(e) => setGear({ ...gear, tireWidthMm: Number(e.target.value) as TireWidth })}
            >
              {TireWidthSchema.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.value}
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
              onChange={(e) => setGear({ ...gear, systemWeightKg: Number(e.target.value) })}
            />
          </label>
          <label className="block">
            Tire setup
            <select className={field} value={gear.tireSetup} onChange={(e) => setGear({ ...gear, tireSetup: e.target.value as GearState['tireSetup'] })}>
              <option value="tubeless">Tubeless</option>
              <option value="clincher">Clincher</option>
            </select>
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={status.kind === 'loading'} className="rounded-md bg-emerald-500 px-3 py-2 font-semibold text-emerald-950 disabled:opacity-50">
              {status.kind === 'loading' ? 'Generating…' : 'Generate checklist'}
            </button>
          </div>
          {status.kind === 'error' && (
            <p role="alert" className="col-span-full text-rose-400">
              {status.message}
            </p>
          )}
        </form>

        {result && (
          <section aria-label="Checklist result" className="space-y-3 rounded-xl bg-slate-900 p-4">
            <p className={`font-semibold ${result.ready ? 'text-emerald-400' : 'text-rose-400'}`}>
              {result.ready ? 'Ready to race' : `Not ready: fix blockers (wear must stay < ${READINESS_MARGIN * 100}% of critical)`}
            </p>
            {taskList('Safety-critical blockers', result.safetyBlockers)}
            {taskList('Drivetrain', result.drivetrainTasks)}
            <section aria-label="Tire pressure">
              <h3 className="font-semibold">Tire pressure</h3>
              <p data-testid="pressure-front" className="text-sm">
                Front: {result.tirePressure.front.bar.toFixed(2)} bar / {result.tirePressure.front.psi.toFixed(0)} psi
              </p>
              <p data-testid="pressure-rear" className="text-sm">
                Rear: {result.tirePressure.rear.bar.toFixed(2)} bar / {result.tirePressure.rear.psi.toFixed(0)} psi
              </p>
            </section>
          </section>
        )}
        {selectedZone && (
          <p className="text-xs text-slate-400">
            Showing {ZONE_NAMES[selectedZone]} components.{' '}
            <button type="button" onClick={() => onSelectZone(null)} className="text-amber-400 underline">
              Show all
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
