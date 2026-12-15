import type { BikeZone, HealthState } from '@bikefit/shared';
import { TriangleAlert, CircleCheck, OctagonAlert, type LucideIcon } from 'lucide-react';

/**
 * Fully controlled road-bike diagram. It never fetches or derives health
 * state: callers pass `zoneStates` + `selectedZone` and react to `onSelectZone`.
 */
export interface RoadBikeDiagramProps {
  zoneStates: Record<BikeZone, HealthState>;
  selectedZone: BikeZone | null;
  onSelectZone: (zone: BikeZone) => void;
  /** Optional per-zone caption shown in the legend (e.g. "Chain 0.5% worn"). */
  labels?: Partial<Record<BikeZone, string>>;
  /** Optional per-zone badge (e.g. an issue count) shown on the hotspot and legend. */
  badges?: Partial<Record<BikeZone, string | number>>;
  className?: string;
}

/** SVG coordinate space; hotspots are positioned as % of this box. */
export const VIEWBOX = { width: 400, height: 240 } as const;
/** Hotspot size in CSS px (h-11/w-11): WCAG 2.5.5 minimum tap target. */
export const HOTSPOT_PX = 44;

export const ZONE_ORDER: readonly BikeZone[] = ['saddle', 'cockpit', 'drivetrain', 'wheels_brakes'];

export const ZONE_NAMES: Record<BikeZone, string> = {
  saddle: 'Saddle',
  cockpit: 'Cockpit',
  drivetrain: 'Drivetrain',
  wheels_brakes: 'Wheels & brakes',
};

/** Hotspot centres in viewBox units. */
export const HOTSPOT_POSITIONS: Record<BikeZone, { x: number; y: number }> = {
  saddle: { x: 145, y: 48 },
  cockpit: { x: 318, y: 60 },
  drivetrain: { x: 175, y: 175 },
  wheels_brakes: { x: 320, y: 170 },
};

interface StateStyle {
  label: string;
  Icon: LucideIcon;
  /** Hotspot fill classes. */
  hotspot: string;
  /** Text colour for legend/state text. */
  text: string;
  /** SVG stroke colour for the zone's bike parts. */
  stroke: string;
}

export const STATE_STYLES: Record<HealthState, StateStyle> = {
  healthy: {
    label: 'Healthy',
    Icon: CircleCheck,
    hotspot: 'bg-emerald-500 text-emerald-950 border-emerald-300',
    text: 'text-emerald-400',
    stroke: 'stroke-emerald-400',
  },
  warning: {
    label: 'Warning',
    Icon: TriangleAlert,
    hotspot: 'bg-amber-400 text-amber-950 border-amber-200',
    text: 'text-amber-300',
    stroke: 'stroke-amber-400',
  },
  critical: {
    label: 'Critical',
    Icon: OctagonAlert,
    hotspot: 'bg-rose-500 text-rose-950 border-rose-300',
    text: 'text-rose-400',
    stroke: 'stroke-rose-400',
  },
};

export function zoneAccessibleName(zone: BikeZone, state: HealthState): string {
  return `${ZONE_NAMES[zone]}: ${STATE_STYLES[state].label}`;
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export function RoadBikeDiagram({
  zoneStates,
  selectedZone,
  onSelectZone,
  labels,
  badges,
  className = '',
}: RoadBikeDiagramProps) {
  const stroke = (zone: BikeZone) => STATE_STYLES[zoneStates[zone]].stroke;
  const dim = (zone: BikeZone) => (selectedZone && selectedZone !== zone ? 'opacity-60' : 'opacity-100');

  return (
    <section
      aria-label="Road bike zones"
      data-testid="road-bike-diagram"
      className={`w-full max-w-2xl min-w-0 rounded-xl bg-slate-900 p-3 text-slate-100 sm:p-4 ${className}`}
    >
      {/* Aspect-ratio box: the SVG and hotspot overlay scale together. */}
      <div className="relative w-full" style={{ aspectRatio: `${VIEWBOX.width} / ${VIEWBOX.height}` }}>
        <svg
          viewBox={`0 0 ${VIEWBOX.width} ${VIEWBOX.height}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 block h-full w-full"
          aria-hidden="true"
          focusable="false"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Wheels + disc brakes */}
          <g data-zone="wheels_brakes" className={`${stroke('wheels_brakes')} ${dim('wheels_brakes')}`}>
            <circle cx="80" cy="170" r="62" strokeWidth="6" />
            <circle cx="80" cy="170" r="55" strokeWidth="1.5" className="stroke-slate-600" />
            <circle cx="320" cy="170" r="62" strokeWidth="6" />
            <circle cx="320" cy="170" r="55" strokeWidth="1.5" className="stroke-slate-600" />
            {/* rotors */}
            <circle cx="80" cy="170" r="14" strokeWidth="3" />
            <circle cx="320" cy="170" r="14" strokeWidth="3" />
            {/* calipers */}
            <rect x="88" y="146" width="12" height="8" rx="2" strokeWidth="3" />
            <rect x="300" y="148" width="12" height="8" rx="2" strokeWidth="3" />
            <circle cx="80" cy="170" r="3" className="fill-slate-300 stroke-slate-300" />
            <circle cx="320" cy="170" r="3" className="fill-slate-300 stroke-slate-300" />
          </g>

          {/* Frame (neutral) */}
          <g className="stroke-slate-400" strokeWidth="6">
            <path d="M80 170 L175 175 L150 72 Z" />
            <path d="M150 74 L292 82 L303 112 L175 175" />
            <path d="M296 80 L320 170" strokeWidth="5" />
            <path d="M150 72 L145 60" strokeWidth="4" />
          </g>

          {/* Saddle */}
          <g data-zone="saddle" className={`${stroke('saddle')} ${dim('saddle')}`}>
            <path d="M118 56 Q140 48 170 54 Q150 62 118 60 Z" strokeWidth="5" />
          </g>

          {/* Cockpit: stem + drop bar */}
          <g data-zone="cockpit" className={`${stroke('cockpit')} ${dim('cockpit')}`} strokeWidth="5">
            <path d="M292 80 L289 66 L312 62" />
            <path d="M312 62 h8 c14 0 16 14 12 26 c-3 9 -10 10 -18 8" />
            <path d="M322 62 l4 -6" strokeWidth="4" />
          </g>

          {/* Drivetrain: chainring, crank, chain, cassette */}
          <g data-zone="drivetrain" className={`${stroke('drivetrain')} ${dim('drivetrain')}`}>
            <circle cx="175" cy="175" r="20" strokeWidth="4" />
            <path d="M175 175 L190 200" strokeWidth="5" />
            <path d="M184 202 h14" strokeWidth="4" />
            <circle cx="80" cy="170" r="9" strokeWidth="3" />
            <path d="M80 161 L175 155 M80 179 L175 195" strokeWidth="2" strokeDasharray="3 3" />
          </g>
        </svg>

        {/* Hotspots: real <button>s so focus, Enter and Space work natively. */}
        {ZONE_ORDER.map((zone) => {
          const state = zoneStates[zone];
          const style = STATE_STYLES[state];
          const selected = selectedZone === zone;
          const badge = badges?.[zone];
          const { x, y } = HOTSPOT_POSITIONS[zone];
          return (
            <button
              key={zone}
              type="button"
              data-zone={zone}
              data-state={state}
              data-selected={selected}
              aria-pressed={selected}
              aria-label={zoneAccessibleName(zone, state)}
              onClick={() => onSelectZone(zone)}
              style={{ left: pct(x, VIEWBOX.width), top: pct(y, VIEWBOX.height) }}
              className={[
                'absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow-lg',
                'transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400',
                style.hotspot,
                selected ? 'z-10 scale-110 ring-4 ring-white ring-offset-2 ring-offset-slate-900' : 'ring-0',
              ].join(' ')}
            >
              <style.Icon aria-hidden="true" className="h-6 w-6" strokeWidth={2.5} />
              {badge !== undefined && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 min-w-5 rounded-full bg-slate-950 px-1 text-center text-xs font-bold leading-5 text-white"
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Text legend: state is always readable without colour. */}
      <ul className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        {ZONE_ORDER.map((zone) => {
          const style = STATE_STYLES[zoneStates[zone]];
          const selected = selectedZone === zone;
          return (
            <li
              key={zone}
              data-testid={`legend-${zone}`}
              className={`flex min-w-0 items-center gap-2 rounded-md border px-2 py-1.5 ${
                selected ? 'border-white bg-slate-800' : 'border-slate-700'
              }`}
            >
              <style.Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${style.text}`} />
              <span className="font-medium">{ZONE_NAMES[zone]}</span>
              <span className={`${style.text} font-semibold`}>{style.label}</span>
              {labels?.[zone] && <span className="truncate text-slate-400">· {labels[zone]}</span>}
              {badges?.[zone] !== undefined && (
                <span className="ml-auto rounded-full bg-slate-700 px-2 text-xs">{badges[zone]}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
