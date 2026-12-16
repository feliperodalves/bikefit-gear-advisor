import { z } from 'zod';

// ---------- Enums (docs/product-and-architecture-spec.md) ----------
export const ZoneSchema = z.enum(['saddle', 'cockpit', 'drivetrain', 'wheels_brakes']);
export type Zone = z.infer<typeof ZoneSchema>;
/** UI-facing alias for {@link Zone}: one of the 4 clickable bike zones. */
export type BikeZone = Zone;

export const HealthStateSchema = z.enum(['healthy', 'warning', 'critical']);
export type HealthState = z.infer<typeof HealthStateSchema>;

export const DiscomfortAreaSchema = z.enum(['lower_back', 'neck', 'hands', 'anterior_knee', 'posterior_knee', 'feet']);
export type DiscomfortArea = z.infer<typeof DiscomfortAreaSchema>;

export const BikeTypeSchema = z.enum(['road', 'mtb']);
export type BikeType = z.infer<typeof BikeTypeSchema>;

export const RoadRidingPositionSchema = z.enum(['hoods', 'drops', 'climbing']);
export const MtbRidingPositionSchema = z.enum(['seated', 'technical_climb', 'descending']);
/** Road positions (Milestone 1 name, used by the UI). */
export const RidingPositionSchema = RoadRidingPositionSchema;
export const RedFlagSymptomSchema = z.enum(['numbness', 'tingling', 'radiating_pain', 'acute_joint_pain', 'swelling', 'pain_off_bike']);

export const TerrainSchema = z.enum(['flat', 'hilly']);
export const WeatherSchema = z.enum(['dry', 'wet']);
export const RoadTireWidthSchema = z.union([z.literal(25), z.literal(28), z.literal(30), z.literal(32)]);
export const MtbTireWidthSchema = z.union([z.literal(56), z.literal(58), z.literal(61), z.literal(64)]);
export const MTB_TIRE_WIDTH_LABELS: Record<MtbTireWidth, string> = {
  56: '2.2" (56 mm)',
  58: '2.3" (58 mm)',
  61: '2.4" (61 mm)',
  64: '2.5" (64 mm)',
};
export type MtbTireWidth = z.infer<typeof MtbTireWidthSchema>;
/** Road widths (Milestone 1 name, used by the UI). */
export const TireWidthSchema = RoadTireWidthSchema;
export type TireWidth = z.infer<typeof TireWidthSchema>;
export const TireSetupSchema = z.enum(['clincher', 'tubeless']);

export const SourceSchema = z.enum(['ai', 'deterministic']);

// ---------- Adjustment ----------
export const AdjustmentParameterSchema = z.enum([
  'saddle_height',
  'saddle_setback',
  'saddle_tilt',
  'cleat_position',
  'stem_height',
  'stem_length',
  'handlebar_rotation',
  'front_tire_pressure',
  'shoe_closure',
]);
export type AdjustmentParameter = z.infer<typeof AdjustmentParameterSchema>;

export const AdjustmentSchema = z
  .object({
    parameter: AdjustmentParameterSchema,
    zone: ZoneSchema,
    /** Recommended single-step value; [min, max] is the doc's range for it. */
    target: z.number(),
    min: z.number(),
    max: z.number(),
    unit: z.enum(['mm', 'deg', 'bar', 'clicks']),
    direction: z.enum(['raise', 'lower', 'forward', 'rearward', 'shorten', 'level', 'rotate_up', 'decrease', 'loosen']),
    rationale: z.string().min(1),
  })
  .strict()
  .refine((a) => a.min <= a.target && a.target <= a.max, { message: 'target must lie within [min, max]' });
export type Adjustment = z.infer<typeof AdjustmentSchema>;

// ---------- POST /api/diagnose-fit ----------
export const DiagnoseFitRequestSchema = z
  .object({
    bikeType: BikeTypeSchema.default('road'),
    area: DiscomfortAreaSchema,
    onsetMinutes: z.number().int().nonnegative(),
    position: z.enum([...RoadRidingPositionSchema.options, ...MtbRidingPositionSchema.options]),
    redFlags: z.array(RedFlagSymptomSchema).default([]),
    measurements: z
      .object({
        saddleHeightMm: z.number().positive(),
        saddleSetbackMm: z.number(),
        stemLengthMm: z.number().positive(),
        spacerStackMm: z.number().nonnegative(),
        saddleTiltDeg: z.number(),
      })
      .partial()
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const positions = v.bikeType === 'mtb' ? MtbRidingPositionSchema : RoadRidingPositionSchema;
    if (!positions.safeParse(v.position).success)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['position'], message: `position must be one of ${positions.options.join(', ')} for bikeType ${v.bikeType}` });
  });
export type DiagnoseFitRequest = z.infer<typeof DiagnoseFitRequestSchema>;

export const TestProtocolSchema = z
  .object({
    ridesMin: z.literal(2),
    ridesMax: z.literal(3),
    rideKmMin: z.union([z.literal(30), z.literal(15)]),
    rideKmMax: z.union([z.literal(60), z.literal(30)]),
    oneVariableAtATime: z.literal(true),
    instructions: z.string().min(1),
  })
  .strict();

/** Shape the LLM must return (no `source`; the server sets it). */
export const FitDiagnosisBodySchema = z
  .object({
    hypotheses: z
      .array(z.object({ rank: z.number().int().positive(), text: z.string().min(1), zone: ZoneSchema }).strict())
      .min(1),
    adjustments: z.array(AdjustmentSchema).min(1),
    affectedZones: z.array(ZoneSchema).min(1),
    testProtocol: TestProtocolSchema,
    redFlag: z.boolean(),
    escalation: z.string().nullable(),
  })
  .strict();
export type FitDiagnosisBody = z.infer<typeof FitDiagnosisBodySchema>;

export const DiagnoseFitResponseSchema = FitDiagnosisBodySchema.extend({ source: SourceSchema });
export type DiagnoseFitResponse = z.infer<typeof DiagnoseFitResponseSchema>;

// ---------- POST /api/pre-race-checklist ----------
const km = z.number().nonnegative();

export const PreRaceRequestSchema = z
  .object({
    bikeType: BikeTypeSchema.default('road'),
    /** Effective km per component (already condition-weighted). */
    components: z
      .object({
        chain: km,
        cassette: km,
        chainrings: km,
        tire_front: km,
        tire_rear: km,
        brake_pads: km,
        cables: km,
        bar_tape: km,
      })
      .strict(),
    systemWeightKg: z.number().positive().max(250),
    tireWidthMm: z.union([RoadTireWidthSchema, MtbTireWidthSchema]),
    tireSetup: TireSetupSchema,
    event: z
      .object({
        distanceKm: z.number().positive(),
        elevationGainM: z.number().nonnegative(),
        expectedWeather: WeatherSchema,
      })
      .strict(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const widths = v.bikeType === 'mtb' ? MtbTireWidthSchema : RoadTireWidthSchema;
    if (!widths.safeParse(v.tireWidthMm).success)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['tireWidthMm'], message: `tireWidthMm ${v.tireWidthMm} is not valid for bikeType ${v.bikeType}` });
  });
export type PreRaceRequest = z.infer<typeof PreRaceRequestSchema>;

export const PressureSchema = z.object({ bar: z.number(), psi: z.number() }).strict();

export const ChecklistTaskSchema = z
  .object({
    id: z.string(),
    category: z.enum(['safety', 'drivetrain', 'setup']),
    zone: ZoneSchema,
    title: z.string(),
    status: z.enum(['pass', 'fail', 'check']),
    /** 1 = blocker/must fix first; higher = lower priority. */
    priority: z.number().int().min(1).max(4),
    detail: z.string(),
  })
  .strict();
export type ChecklistTask = z.infer<typeof ChecklistTaskSchema>;

export const PreRaceResponseSchema = z
  .object({
    source: SourceSchema,
    ready: z.boolean(),
    safetyBlockers: z.array(ChecklistTaskSchema),
    drivetrainTasks: z.array(ChecklistTaskSchema),
    setupTasks: z.array(ChecklistTaskSchema),
    tirePressure: z.object({ front: PressureSchema, rear: PressureSchema }).strict(),
    checklist: z.array(ChecklistTaskSchema),
  })
  .strict();
export type PreRaceResponse = z.infer<typeof PreRaceResponseSchema>;
