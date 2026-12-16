import {
  PreRaceResponseSchema,
  READINESS_MARGIN,
  WEAR_THRESHOLDS,
  computeTirePressure,
  type ChecklistTask,
  type PreRaceRequest,
  type PreRaceResponse,
  type ThresholdComponent,
} from '@bikefit/shared';

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Rules §3 "< 85%" check: effective km must stay below 85% of the critical threshold. */
function marginTask(
  id: string,
  component: ThresholdComponent,
  km: number,
  category: ChecklistTask['category'],
  zone: ChecklistTask['zone'],
  title: string,
): ChecklistTask {
  const ratio = km / WEAR_THRESHOLDS[component].criticalKm;
  const ok = ratio < READINESS_MARGIN;
  return {
    id,
    category,
    zone,
    title,
    status: ok ? 'pass' : 'fail',
    priority: ok ? 4 : category === 'safety' ? 1 : 2,
    detail: `${Math.round(km)} / ${WEAR_THRESHOLDS[component].criticalKm} effective km (${pct(ratio)}); must be < ${pct(READINESS_MARGIN)}.`,
  };
}

const check = (id: string, category: ChecklistTask['category'], zone: ChecklistTask['zone'], title: string, detail: string): ChecklistTask => ({
  id,
  category,
  zone,
  title,
  status: 'check',
  priority: 3,
  detail,
});

export function preRaceChecklist(input: PreRaceRequest): PreRaceResponse {
  const c = input.components;
  const tireWorst = Math.max(c.tire_front / WEAR_THRESHOLDS.tire_front.criticalKm, c.tire_rear / WEAR_THRESHOLDS.tire_rear.criticalKm);

  const safetyBlockers: ChecklistTask[] = [
    marginTask('brake_pads', 'brake_pads', c.brake_pads, 'safety', 'wheels_brakes', 'Disc brake pads'),
    {
      ...check('tire_sidewalls', 'safety', 'wheels_brakes', 'Tire sidewall integrity', 'Inspect both sidewalls for cuts; check tread wear indicators.'),
      ...(tireWorst >= READINESS_MARGIN && { status: 'fail' as const, priority: 1, detail: `Tire wear at ${pct(tireWorst)} of critical; replace before the event.` }),
    },
    check('torque', 'safety', 'cockpit', 'Thru-axle & stem bolt torque', 'Torque thru-axles and stem bolts to spec.'),
  ];

  const drivetrainTasks: ChecklistTask[] = [
    marginTask('chain', 'chain', c.chain, 'drivetrain', 'drivetrain', 'Chain wear'),
    check('lube', 'drivetrain', 'drivetrain', 'Fresh lube/wax', 'Apply fresh lube or wax 12–24 h before the event.'),
    check('indexing', 'drivetrain', 'drivetrain', 'Derailleur indexing', 'Verify indexing across the full cassette.'),
  ];

  const tirePressure = computeTirePressure({
    systemWeightKg: input.systemWeightKg,
    tireWidthMm: input.tireWidthMm,
    tireSetup: input.tireSetup,
    weather: input.event.expectedWeather,
  }, input.bikeType);
  const setupTasks: ChecklistTask[] = [
    check(
      'tire_pressure',
      'setup',
      'wheels_brakes',
      'Set tire pressure',
      `Front ${tirePressure.front.bar.toFixed(2)} bar (${tirePressure.front.psi.toFixed(0)} psi), rear ${tirePressure.rear.bar.toFixed(2)} bar (${tirePressure.rear.psi.toFixed(0)} psi) for ${input.tireWidthMm} mm ${input.tireSetup}, ${input.event.expectedWeather} roads.`,
    ),
  ];

  const all = [...safetyBlockers, ...drivetrainTasks, ...setupTasks];
  const checklist = all
    .map((t, i) => ({ t, i }))
    .sort((a, b) => a.t.priority - b.t.priority || a.i - b.i)
    .map(({ t }) => t);

  return PreRaceResponseSchema.parse({
    source: 'deterministic',
    ready: !all.some((t) => t.status === 'fail'),
    safetyBlockers,
    drivetrainTasks,
    setupTasks,
    tirePressure,
    checklist,
  });
}
