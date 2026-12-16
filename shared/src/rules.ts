/**
 * Domain rules transcribed from docs/biomechanics-and-maintenance-rules.md
 * (context repo) and docs/product-and-architecture-spec.md.
 * Every value below must be traceable to one of those docs; section refs in comments.
 */
import type { Adjustment, AdjustmentParameter, BikeType, DiscomfortArea, Zone } from './schemas';

// ---------- Units ----------
/** psi is display-only; bar is stored. */
export const PSI_PER_BAR = 14.5038;
export const barToPsi = (bar: number): number => bar * PSI_PER_BAR;

// ---------- Spec "Metric Precision & Safe Micro-Adjustments" + rules §1 ranges ----------
/**
 * Single-step bounds per adjustable parameter. 'mm' caps come from the spec
 * (±5 mm saddle/setback/cleat, ±10 mm stem/spacers). 'deg' / 'bar' / 'clicks'
 * bounds are the ranges the rules doc itself prescribes (§1).
 * Sign conventions: setback/cleat positive = rearward; height positive = up;
 * stem_length positive = longer; tilt is the absolute nose angle (negative = nose down).
 */
export const PARAMETER_RULES: Record<
  AdjustmentParameter,
  { zone: Zone; unit: Adjustment['unit']; min: number; max: number }
> = {
  saddle_height: { zone: 'saddle', unit: 'mm', min: -5, max: 5 },
  saddle_setback: { zone: 'saddle', unit: 'mm', min: -5, max: 5 },
  cleat_position: { zone: 'drivetrain', unit: 'mm', min: -5, max: 5 },
  stem_height: { zone: 'cockpit', unit: 'mm', min: -10, max: 10 },
  stem_length: { zone: 'cockpit', unit: 'mm', min: -10, max: 10 },
  saddle_tilt: { zone: 'saddle', unit: 'deg', min: -1.5, max: 0 }, // "0° to −1.5°"
  handlebar_rotation: { zone: 'cockpit', unit: 'deg', min: -3, max: 3 }, // "2–3°"
  front_tire_pressure: { zone: 'wheels_brakes', unit: 'bar', min: -0.7, max: 0 }, // "0.35–0.7 bar"
  shoe_closure: { zone: 'drivetrain', unit: 'clicks', min: -2, max: 2 }, // "1–2 clicks"
};

// ---------- Rules §1 note: test protocol ----------
export const TEST_PROTOCOL = {
  ridesMin: 2,
  ridesMax: 3,
  rideKmMin: 30,
  rideKmMax: 60,
  oneVariableAtATime: true,
  instructions:
    'Apply one adjustment at a time and test over 2–3 rides of 30–60 km before changing anything else.',
} as const;

// ---------- Rules §1: symptom-to-adjustment matrix ----------
export interface FitMatrixRow {
  onset: string;
  hypotheses: { text: string; zone: Zone }[];
  adjustments: Adjustment[];
  escalation: string;
}

export const FIT_MATRIX: Record<DiscomfortArea, FitMatrixRow> = {
  lower_back: {
    onset: 'Gradual (> 45 min) or on sustained climbs',
    hypotheses: [
      { text: 'Excessive reach/drop', zone: 'cockpit' },
      { text: 'Saddle too high causing pelvic rocking', zone: 'saddle' },
      { text: 'Excessive forward saddle tilt', zone: 'saddle' },
    ],
    adjustments: [
      { parameter: 'stem_height', zone: 'cockpit', target: 5, min: 5, max: 10, unit: 'mm', direction: 'raise', rationale: 'Raise stem/spacers by 5–10 mm or flip stem.' },
      { parameter: 'saddle_height', zone: 'saddle', target: -3, min: -5, max: -3, unit: 'mm', direction: 'lower', rationale: 'Lower saddle height by 3–5 mm.' },
      { parameter: 'saddle_tilt', zone: 'saddle', target: -1.5, min: -1.5, max: 0, unit: 'deg', direction: 'level', rationale: 'Level saddle nose to 0° to −1.5°.' },
    ],
    escalation:
      'Sharp radiating pain, numbness in legs/glutes, or pain persisting off the bike → recommend professional bike fitter or sports physician.',
  },
  neck: {
    onset: 'After 60+ min in drops or hoods',
    hypotheses: [
      { text: 'Handlebar drop too aggressive', zone: 'cockpit' },
      { text: 'Excessive reach', zone: 'cockpit' },
      { text: 'Downward helmet/visor tilt', zone: 'cockpit' },
    ],
    adjustments: [
      { parameter: 'stem_height', zone: 'cockpit', target: 5, min: 5, max: 10, unit: 'mm', direction: 'raise', rationale: 'Raise handlebar stack by 5–10 mm.' },
      { parameter: 'stem_length', zone: 'cockpit', target: -10, min: -10, max: -10, unit: 'mm', direction: 'shorten', rationale: 'Shorten stem by 10 mm.' },
      { parameter: 'saddle_setback', zone: 'saddle', target: -3, min: -5, max: -3, unit: 'mm', direction: 'forward', rationale: 'Or slide saddle forward 3–5 mm (verify knee balance).' },
    ],
    escalation: 'Tingling/numbness radiating down arms or fingers → immediate medical evaluation.',
  },
  hands: {
    onset: 'Within 30–60 min on flat/rough roads',
    hypotheses: [
      { text: 'Excessive weight on hands due to downward-tilted saddle', zone: 'saddle' },
      { text: 'Overly long reach', zone: 'cockpit' },
      { text: 'High tire pressure', zone: 'wheels_brakes' },
    ],
    adjustments: [
      { parameter: 'saddle_tilt', zone: 'saddle', target: 0, min: -1.5, max: 0, unit: 'deg', direction: 'level', rationale: 'Level saddle (reduce nose-down tilt).' },
      { parameter: 'handlebar_rotation', zone: 'cockpit', target: 2, min: 2, max: 3, unit: 'deg', direction: 'rotate_up', rationale: 'Rotate handlebars upward 2–3° so hoods are neutral.' },
      { parameter: 'front_tire_pressure', zone: 'wheels_brakes', target: -0.35, min: -0.7, max: -0.35, unit: 'bar', direction: 'decrease', rationale: 'Lower front tire pressure by 5–10 psi (0.35–0.7 bar).' },
    ],
    escalation: 'Persistent finger numbness after ride ends → stop riding until evaluated.',
  },
  anterior_knee: {
    onset: 'During climbs or high-torque accelerations',
    hypotheses: [
      { text: 'Saddle too low', zone: 'saddle' },
      { text: 'Saddle too far forward', zone: 'saddle' },
      { text: 'Cleats positioned too far forward', zone: 'drivetrain' },
    ],
    adjustments: [
      { parameter: 'saddle_height', zone: 'saddle', target: 3, min: 3, max: 5, unit: 'mm', direction: 'raise', rationale: 'Raise saddle height by 3–5 mm.' },
      { parameter: 'saddle_setback', zone: 'saddle', target: 3, min: 3, max: 5, unit: 'mm', direction: 'rearward', rationale: 'Move saddle setback rearward by 3–5 mm.' },
      { parameter: 'cleat_position', zone: 'drivetrain', target: 2, min: 2, max: 3, unit: 'mm', direction: 'rearward', rationale: 'Shift cleats rearward by 2–3 mm.' },
    ],
    escalation: 'Acute joint swelling, clicking with sharp pain, or pain on stairs.',
  },
  posterior_knee: {
    onset: 'Later in rides or high-cadence efforts',
    hypotheses: [
      { text: 'Saddle too high', zone: 'saddle' },
      { text: 'Saddle setback too far back', zone: 'saddle' },
    ],
    adjustments: [
      { parameter: 'saddle_height', zone: 'saddle', target: -3, min: -5, max: -3, unit: 'mm', direction: 'lower', rationale: 'Lower saddle height by 3–5 mm.' },
      { parameter: 'saddle_setback', zone: 'saddle', target: -3, min: -5, max: -3, unit: 'mm', direction: 'forward', rationale: 'Move saddle forward by 3–5 mm.' },
    ],
    escalation: 'Sharp tendon pain behind the knee.',
  },
  feet: {
    onset: 'After 60–90 min, especially in warm weather',
    hypotheses: [
      { text: 'Cleats too far forward (pressure on metatarsal heads)', zone: 'drivetrain' },
      { text: 'Narrow shoe box', zone: 'drivetrain' },
      { text: 'Over-tightened dials', zone: 'drivetrain' },
    ],
    adjustments: [
      { parameter: 'cleat_position', zone: 'drivetrain', target: 3, min: 3, max: 5, unit: 'mm', direction: 'rearward', rationale: 'Move cleats rearward by 3–5 mm.' },
      { parameter: 'shoe_closure', zone: 'drivetrain', target: -1, min: -2, max: -1, unit: 'clicks', direction: 'loosen', rationale: 'Loosen forefoot closure by 1–2 clicks. Also check arch support insole.' },
    ],
    escalation: "Burning pain persisting off the bike (Morton's neuroma risk).",
  },
};

// ---------- Rules §4: MTB test protocol & symptom-to-adjustment matrix ----------
export const MTB_TEST_PROTOCOL = {
  ridesMin: 2,
  ridesMax: 3,
  rideKmMin: 15,
  rideKmMax: 30,
  oneVariableAtATime: true,
  instructions:
    'Apply one adjustment at a time and test over 2–3 trail rides of 15–30 km before changing anything else.',
} as const;

export const MTB_FIT_MATRIX: Record<DiscomfortArea, FitMatrixRow> = {
  lower_back: {
    onset: 'Gradual on long seated climbs or technical climbing',
    hypotheses: [
      { text: 'Cockpit too low/long for the trail position', zone: 'cockpit' },
      { text: 'Saddle too high causing pelvic rocking on climbs', zone: 'saddle' },
      { text: 'Saddle nose tilted down on steep climbs', zone: 'saddle' },
    ],
    adjustments: [
      { parameter: 'stem_height', zone: 'cockpit', target: 5, min: 5, max: 10, unit: 'mm', direction: 'raise', rationale: 'Raise stem/riser bar stack by 5–10 mm.' },
      { parameter: 'saddle_height', zone: 'saddle', target: -3, min: -5, max: -3, unit: 'mm', direction: 'lower', rationale: 'Lower saddle height by 3–5 mm.' },
      { parameter: 'saddle_tilt', zone: 'saddle', target: -1.5, min: -1.5, max: 0, unit: 'deg', direction: 'level', rationale: 'Level saddle nose to 0° to -1.5°.' },
    ],
    escalation:
      'Sharp radiating pain, numbness in legs/glutes, or pain persisting off the bike → recommend professional bike fitter or sports physician.',
  },
  neck: {
    onset: 'After long descents or extended technical sections',
    hypotheses: [
      { text: 'Handlebar too low for descending posture', zone: 'cockpit' },
      { text: 'Excessive reach to the grips', zone: 'cockpit' },
    ],
    adjustments: [
      { parameter: 'stem_height', zone: 'cockpit', target: 5, min: 5, max: 10, unit: 'mm', direction: 'raise', rationale: 'Raise stem/riser stack by 5–10 mm.' },
      { parameter: 'stem_length', zone: 'cockpit', target: -5, min: -10, max: -5, unit: 'mm', direction: 'shorten', rationale: 'Shorten stem by 5–10 mm.' },
    ],
    escalation: 'Tingling/numbness radiating down arms or fingers → immediate medical evaluation.',
  },
  hands: {
    onset: 'Within 30–60 min on rough descents or rooty trails',
    hypotheses: [
      { text: 'Front tire pressure too high transmitting trail chatter', zone: 'wheels_brakes' },
      { text: 'Handlebar/brake levers rotated so wrists are bent', zone: 'cockpit' },
      { text: 'Overly long reach loading the hands', zone: 'cockpit' },
    ],
    adjustments: [
      { parameter: 'front_tire_pressure', zone: 'wheels_brakes', target: -0.1, min: -0.2, max: -0.1, unit: 'bar', direction: 'decrease', rationale: 'Lower front tire pressure by 0.10–0.20 bar.' },
      { parameter: 'handlebar_rotation', zone: 'cockpit', target: 2, min: 2, max: 3, unit: 'deg', direction: 'rotate_up', rationale: 'Rotate handlebar/brake levers 2–3° so wrists stay neutral.' },
      { parameter: 'stem_length', zone: 'cockpit', target: -5, min: -10, max: -5, unit: 'mm', direction: 'shorten', rationale: 'Shorten stem by 5–10 mm.' },
    ],
    escalation: 'Persistent finger numbness after ride ends → stop riding until evaluated.',
  },
  anterior_knee: {
    onset: 'During steep seated or technical climbs',
    hypotheses: [
      { text: 'Saddle too low', zone: 'saddle' },
      { text: 'Saddle too far forward', zone: 'saddle' },
      { text: 'Cleats positioned too far forward', zone: 'drivetrain' },
    ],
    adjustments: [
      { parameter: 'saddle_height', zone: 'saddle', target: 3, min: 3, max: 5, unit: 'mm', direction: 'raise', rationale: 'Raise saddle height by 3–5 mm.' },
      { parameter: 'saddle_setback', zone: 'saddle', target: 3, min: 3, max: 5, unit: 'mm', direction: 'rearward', rationale: 'Move saddle rearward by 3–5 mm.' },
      { parameter: 'cleat_position', zone: 'drivetrain', target: 3, min: 3, max: 5, unit: 'mm', direction: 'rearward', rationale: 'Shift cleats rearward by 3–5 mm.' },
    ],
    escalation: 'Acute joint swelling, clicking with sharp pain, or pain on stairs.',
  },
  posterior_knee: {
    onset: 'Later in rides or on long seated climbs',
    hypotheses: [
      { text: 'Saddle too high', zone: 'saddle' },
      { text: 'Saddle setback too far back', zone: 'saddle' },
    ],
    adjustments: [
      { parameter: 'saddle_height', zone: 'saddle', target: -3, min: -5, max: -3, unit: 'mm', direction: 'lower', rationale: 'Lower saddle height by 3–5 mm.' },
      { parameter: 'saddle_setback', zone: 'saddle', target: -3, min: -5, max: -3, unit: 'mm', direction: 'forward', rationale: 'Move saddle forward by 3–5 mm.' },
    ],
    escalation: 'Sharp tendon pain behind the knee.',
  },
  feet: {
    onset: 'During long descents standing on the pedals',
    hypotheses: [
      { text: 'Cleats too far forward (pressure on metatarsal heads)', zone: 'drivetrain' },
      { text: 'Over-tightened shoe closure', zone: 'drivetrain' },
    ],
    adjustments: [
      { parameter: 'cleat_position', zone: 'drivetrain', target: 3, min: 3, max: 5, unit: 'mm', direction: 'rearward', rationale: 'Move cleats rearward by 3–5 mm.' },
      { parameter: 'shoe_closure', zone: 'drivetrain', target: -1, min: -2, max: -1, unit: 'clicks', direction: 'loosen', rationale: 'Loosen forefoot closure by 1–2 clicks.' },
    ],
    escalation: "Burning pain persisting off the bike (Morton's neuroma risk).",
  },
};

export const getFitMatrix = (bikeType: BikeType): Record<DiscomfortArea, FitMatrixRow> =>
  bikeType === 'mtb' ? MTB_FIT_MATRIX : FIT_MATRIX;

const COMPONENT_LABELS: Record<WearComponent, string> = {
  chain: 'Chain',
  cassette: 'Cassette',
  chainrings: 'Chainrings',
  tire_front: 'Front tire',
  tire_rear: 'Rear tire',
  brake_pads: 'Brake pads',
  bearings: 'Bearings',
  cables: 'Cables',
  bar_tape: 'Bar tape',
};

export const getComponentLabel = (id: WearComponent, bikeType: BikeType): string =>
  id === 'bar_tape' && bikeType === 'mtb' ? 'Handlebar grips' : COMPONENT_LABELS[id];

// ---------- Rules §2: condition multipliers ----------
export const WEAR_COMPONENTS = [
  'chain',
  'cassette',
  'chainrings',
  'tire_front',
  'tire_rear',
  'brake_pads',
  'bearings',
  'cables',
  'bar_tape',
] as const;
export type WearComponent = (typeof WEAR_COMPONENTS)[number];

/** Hilly 1.2x: "Drivetrain & brake pads". Wet 1.5x: "Chain, cassette, brake pads, bearings". Dry/flat 1.0x. */
export const HILLY_MULTIPLIER = 1.2;
export const WET_MULTIPLIER = 1.5;
export const HILLY_COMPONENTS: readonly WearComponent[] = ['chain', 'cassette', 'chainrings', 'brake_pads'];
export const WET_COMPONENTS: readonly WearComponent[] = ['chain', 'cassette', 'brake_pads', 'bearings'];

// ---------- Rules §2: baseline lifespan thresholds (effective km) ----------
/** Bearings have a wet multiplier but no threshold in the doc. Month limits for cables/bar tape are not tracked here. */
export type ThresholdComponent = Exclude<WearComponent, 'bearings'>;
export const WEAR_THRESHOLDS: Record<ThresholdComponent, { warningKm: number; criticalKm: number }> = {
  chain: { warningKm: 2500, criticalKm: 3500 },
  cassette: { warningKm: 7500, criticalKm: 10500 },
  chainrings: { warningKm: 15000, criticalKm: 20000 },
  tire_rear: { warningKm: 3500, criticalKm: 4500 },
  tire_front: { warningKm: 5000, criticalKm: 6500 },
  brake_pads: { warningKm: 2000, criticalKm: 3000 },
  cables: { warningKm: 4000, criticalKm: 6000 },
  bar_tape: { warningKm: 4000, criticalKm: 6000 },
};

// ---------- Rules §3: readiness ----------
/** A safety/drivetrain item passes only while effective km < 85% of its critical threshold. */
export const READINESS_MARGIN = 0.85;
