import { useState, type FormEvent } from 'react';
import { OctagonAlert } from 'lucide-react';
import {
  barToPsi,
  DiagnoseFitRequestSchema,
  DiagnoseFitResponseSchema,
  DiscomfortAreaSchema,
  RedFlagSymptomSchema,
  type Adjustment,
  type BikeType,
  type BikeZone,
  type HealthState,
} from '@bikefit/shared';
import { ZONE_NAMES, ZONE_ORDER } from '../components/RoadBikeDiagram';
import { useFleet, type BikeRecord } from '../state/fleetStore';

const POSITIONS: Record<BikeType, [string, string][]> = {
  road: [['hoods', 'Hoods'], ['drops', 'Drops'], ['climbing', 'Climbing']],
  mtb: [['seated', 'Seated pedaling'], ['technical_climb', 'Technical climb'], ['descending', 'Attack (descending)']],
};

/** Pin states for a bike's last fit result: affected zones warn, or go critical on a red flag. */
export function fitZoneStates(lastFit: BikeRecord['lastFit']): Record<BikeZone, HealthState> {
  return Object.fromEntries(
    ZONE_ORDER.map((z) => [z, lastFit?.affectedZones.includes(z) ? (lastFit.redFlag ? 'critical' : 'warning') : 'healthy']),
  ) as Record<BikeZone, HealthState>;
}

type RedFlag = (typeof RedFlagSymptomSchema.options)[number];

const AREA_LABELS: Record<(typeof DiscomfortAreaSchema.options)[number], string> = {
  lower_back: 'Lower back',
  neck: 'Neck / shoulders',
  hands: 'Hands / wrists',
  anterior_knee: 'Front of knee',
  posterior_knee: 'Back of knee',
  feet: 'Feet',
};

/** Phrased from the escalation criteria in docs/biomechanics-and-maintenance-rules.md §1. */
const RED_FLAG_LABELS: Record<RedFlag, string> = {
  numbness: 'Numbness (legs, glutes, fingers)',
  tingling: 'Tingling radiating down arms or fingers',
  radiating_pain: 'Sharp radiating pain',
  acute_joint_pain: 'Sharp joint or tendon pain',
  swelling: 'Acute joint swelling',
  pain_off_bike: 'Pain persisting off the bike',
};

const MEASUREMENTS = [
  ['saddleHeightMm', 'Saddle height (mm)'],
  ['saddleSetbackMm', 'Saddle setback (mm)'],
  ['stemLengthMm', 'Stem length (mm)'],
  ['spacerStackMm', 'Spacer stack (mm)'],
  ['saddleTiltDeg', 'Saddle tilt (°)'],
] as const;
type MeasurementKey = (typeof MEASUREMENTS)[number][0];

const NOUNS: Record<Adjustment['parameter'], string> = {
  saddle_height: 'saddle',
  saddle_setback: 'saddle',
  saddle_tilt: 'saddle nose',
  cleat_position: 'cleats',
  stem_height: 'stem',
  stem_length: 'stem',
  handlebar_rotation: 'handlebars',
  front_tire_pressure: 'pressure',
  shoe_closure: 'shoe dial',
};

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

/** e.g. 'Raise saddle +3 to +5 mm', 'Tilt saddle nose 0° to −1.5°', 'Loosen shoe dial 1–2 clicks'. */
export function formatAdjustment(a: Adjustment): string {
  const noun = NOUNS[a.parameter];
  const action =
    a.direction === 'forward' || a.direction === 'rearward'
      ? `Move ${noun} ${a.direction}`
      : a.direction === 'rotate_up'
        ? `Rotate ${noun} up`
        : `${{ raise: 'Raise', lower: 'Lower', shorten: 'Shorten', level: 'Tilt', decrease: 'Lower', loosen: 'Loosen' }[a.direction]} ${noun}`;
  // Closest-to-zero bound first.
  const [near, far] = Math.abs(a.min) <= Math.abs(a.max) ? [a.min, a.max] : [a.max, a.min];
  if (a.unit === 'clicks') {
    const [lo, hi] = [Math.abs(near), Math.abs(far)];
    return `${action} ${lo === hi ? lo : `${lo}–${hi}`} clicks`;
  }
  const u = a.unit === 'deg' ? '°' : ` ${a.unit}`;
  const range = near === far ? `${signed(near)}${u}` : a.unit === 'deg' ? `${signed(near)}° to ${signed(far)}°` : `${signed(near)} to ${signed(far)}${u}`;
  const psi = a.unit === 'bar' ? ` (${Math.round(Math.abs(barToPsi(near)))}–${Math.round(Math.abs(barToPsi(far)))} psi)` : '';
  return `${action} ${range}${psi}`;
}

export interface FitTriageProps {
  selectedZone: BikeZone | null;
  onSelectZone: (zone: BikeZone | null) => void;
}

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string };

const field = 'mt-1 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-cta-secondary)] px-2 py-1.5 text-[var(--ink-primary)]';
const errorText = 'mt-1 text-sm text-[var(--status-critical)]';

/** Fit triage for the fleet's active bike; the result is persisted as the bike's `lastFit`. */
export function FitTriage({ selectedZone, onSelectZone }: FitTriageProps) {
  const fleet = useFleet();
  const bike = fleet.bikes.find((b) => b.id === fleet.activeBikeId);
  const bikeType = bike?.bikeType ?? 'road';
  const [area, setArea] = useState('');
  const [onset, setOnset] = useState('');
  const [position, setPosition] = useState(POSITIONS[bikeType][0][0]);
  const [redFlags, setRedFlags] = useState<RedFlag[]>([]);
  const [measurements, setMeasurements] = useState<Record<MeasurementKey, string>>({
    saddleHeightMm: '',
    saddleSetbackMm: '',
    stemLengthMm: '',
    spacerStackMm: '',
    saddleTiltDeg: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  if (!bike) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const filled = Object.fromEntries(
      Object.entries(measurements)
        .filter(([, v]) => v !== '')
        .map(([k, v]) => [k, Number(v)]),
    );
    const parsed = DiagnoseFitRequestSchema.safeParse({
      bikeType,
      area: area || undefined,
      onsetMinutes: onset === '' ? undefined : Number(onset),
      position,
      redFlags,
      ...(Object.keys(filled).length ? { measurements: filled } : {}),
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[i.path.length - 1]), i.message])));
      return;
    }
    setErrors({});
    setStatus({ kind: 'loading' });
    let res: Response;
    try {
      res = await fetch('/api/diagnose-fit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
    } catch {
      setStatus({ kind: 'error', message: 'API unreachable. Check that the server is running and try again.' });
      return;
    }
    const body = DiagnoseFitResponseSchema.safeParse(res.ok ? await res.json().catch(() => null) : null);
    if (!body.success) {
      setStatus({ kind: 'error', message: `Diagnosis failed (HTTP ${res.status}). Please try again.` });
      return;
    }
    setStatus({ kind: 'idle' });
    fleet.saveBikeFitResult(bike!.id, body.data);
    onSelectZone([...body.data.hypotheses].sort((a, b) => a.rank - b.rank)[0].zone);
  }

  const result = bike.lastFit ?? null;
  const filterZone = result && selectedZone && result.adjustments.some((a) => a.zone === selectedZone) ? selectedZone : null;
  const adjustments = result?.adjustments.filter((a) => !filterZone || a.zone === filterZone) ?? [];

  return (
    <div className="grid gap-6">
      <form noValidate onSubmit={submit} aria-label="Fit triage" className="min-w-0 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <label className="block text-sm">
          Discomfort area
          <select aria-invalid={!!errors.area} className={field} value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">Select an area…</option>
            {DiscomfortAreaSchema.options.map((a) => (
              <option key={a} value={a}>
                {AREA_LABELS[a]}
              </option>
            ))}
          </select>
          {errors.area && <p className={errorText}>{errors.area}</p>}
        </label>
        <label className="block text-sm">
          Onset (minutes into ride)
          <input type="number" aria-invalid={!!errors.onsetMinutes} className={field} value={onset} onChange={(e) => setOnset(e.target.value)} />
          {errors.onsetMinutes && <p className={errorText}>{errors.onsetMinutes}</p>}
        </label>
        <label className="block text-sm">
          Riding position
          <select className={field} value={position} onChange={(e) => setPosition(e.target.value)}>
            {POSITIONS[bikeType].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className="font-medium text-[var(--status-critical)]">Red-flag symptoms (tick any that apply)</legend>
          {RedFlagSymptomSchema.options.map((f) => (
            <label key={f} className="mt-1 flex items-center gap-2">
              <input
                type="checkbox"
                checked={redFlags.includes(f)}
                onChange={(e) => setRedFlags(e.target.checked ? [...redFlags, f] : redFlags.filter((x) => x !== f))}
              />
              {RED_FLAG_LABELS[f]}
            </label>
          ))}
        </fieldset>
        <fieldset className="grid grid-cols-2 gap-3 text-sm">
          <legend className="font-medium">Measurements (optional)</legend>
          {MEASUREMENTS.map(([key, label]) => (
            <label key={key} className="block">
              {label}
              <input
                type="number"
                step="any"
                className={field}
                value={measurements[key]}
                onChange={(e) => setMeasurements({ ...measurements, [key]: e.target.value })}
              />
              {errors[key] && <p className={errorText}>{errors[key]}</p>}
            </label>
          ))}
        </fieldset>
        <button
          type="submit"
          disabled={status.kind === 'loading'}
          className="rounded-md bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-ink)] disabled:opacity-50"
        >
          {status.kind === 'loading' ? 'Analysing…' : 'Run triage'}
        </button>
        {status.kind === 'error' && (
          <p role="alert" className="text-sm text-[var(--status-critical)]">
            {status.message}
          </p>
        )}
      </form>

      <div className="min-w-0 space-y-4">
        {result && (
          <section aria-label="Triage result" className="space-y-4">
            <p className="text-xs uppercase tracking-wide text-[var(--ink-muted)]">
              Source: {result.source === 'ai' ? 'AI (rule-guarded)' : 'Deterministic rules engine'}
            </p>
            <ol aria-label="Hypotheses" className="list-decimal space-y-1 pl-5">
              {[...result.hypotheses]
                .sort((a, b) => a.rank - b.rank)
                .map((h) => (
                  <li key={h.rank}>
                    {h.text} <span className="text-[var(--ink-muted)]">· {ZONE_NAMES[h.zone]}</span>
                  </li>
                ))}
            </ol>
            {result.redFlag && (
              <div role="alert" className="flex gap-3 rounded-lg border border-2 border-[var(--status-critical)] bg-[var(--bg-surface)] p-3 text-[var(--ink-primary)]">
                <OctagonAlert aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--status-critical)]" />
                <div>
                  <p className="font-semibold">Stop and get checked before adjusting your bike</p>
                  <p>{result.escalation}</p>
                </div>
              </div>
            )}
            <ul aria-label="Adjustments" className={`space-y-2 ${result.redFlag ? 'opacity-50' : ''}`}>
              {adjustments.map((a) => (
                <li key={a.parameter}>
                  <button
                    type="button"
                    data-zone={a.zone}
                    onClick={() => onSelectZone(a.zone)}
                    className={`w-full rounded-lg border bg-[var(--bg-surface)] p-3 text-left ${
                      selectedZone === a.zone ? 'border-[var(--border-active)]' : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <span className="block font-semibold text-[var(--ink-primary)]">{formatAdjustment(a)}</span>
                    <span className="block text-sm text-[var(--ink-muted)]">{a.rationale}</span>
                  </button>
                </li>
              ))}
            </ul>
            {selectedZone && (
              <button type="button" onClick={() => onSelectZone(null)} className="min-h-11 whitespace-nowrap text-sm text-[var(--ink-secondary)] underline">
                Show all
              </button>
            )}
            <p className="rounded-lg border border-[var(--status-healthy)] p-3 text-sm">
              <span className="font-semibold text-[var(--status-healthy)]">Test-ride protocol: </span>
              Change one variable at a time, then test over {result.testProtocol.ridesMin}–{result.testProtocol.ridesMax} rides of{' '}
              {result.testProtocol.rideKmMin}–{result.testProtocol.rideKmMax} km.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
