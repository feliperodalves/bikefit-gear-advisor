import {
  DiagnoseFitResponseSchema,
  FitDiagnosisBodySchema,
  MTB_TEST_PROTOCOL,
  PARAMETER_RULES,
  TEST_PROTOCOL,
  getFitMatrix,
  type Adjustment,
  type DiagnoseFitRequest,
  type DiagnoseFitResponse,
  type FitDiagnosisBody,
  type Zone,
} from '@bikefit/shared';
import type { LlmClient } from './llm';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const protocolFor = (input: DiagnoseFitRequest) => ({ ...(input.bikeType === 'mtb' ? MTB_TEST_PROTOCOL : TEST_PROTOCOL) });

/** Rules-engine answer straight from the doc's matrix row. */
export function deterministicDiagnosis(input: DiagnoseFitRequest): FitDiagnosisBody {
  const row = getFitMatrix(input.bikeType)[input.area];
  const redFlag = input.redFlags.length > 0;
  return {
    hypotheses: row.hypotheses.map((h, i) => ({ rank: i + 1, ...h })),
    adjustments: row.adjustments,
    affectedZones: [...new Set<Zone>(row.adjustments.map((a) => a.zone))],
    testProtocol: protocolFor(input),
    redFlag,
    escalation: redFlag ? row.escalation : null,
  };
}

/**
 * Deterministic guard applied to every AI answer: clamps each adjustment to its
 * single-step bounds, forces zone/protocol from the rules, and forces the red flag
 * whenever the rider reported a red-flag symptom. Throws if a unit contradicts the rules.
 */
export function guardDiagnosis(body: FitDiagnosisBody, input: DiagnoseFitRequest): FitDiagnosisBody {
  const adjustments: Adjustment[] = body.adjustments.map((a) => {
    const rule = PARAMETER_RULES[a.parameter];
    if (a.unit !== rule.unit) throw new Error(`unit ${a.unit} invalid for ${a.parameter}`);
    return {
      ...a,
      zone: rule.zone,
      target: clamp(a.target, rule.min, rule.max),
      min: clamp(a.min, rule.min, rule.max),
      max: clamp(a.max, rule.min, rule.max),
    };
  });
  const redFlag = body.redFlag || input.redFlags.length > 0;
  return {
    hypotheses: body.hypotheses,
    adjustments,
    affectedZones: [...new Set<Zone>([...body.affectedZones, ...adjustments.map((a) => a.zone)])],
    testProtocol: protocolFor(input),
    redFlag,
    escalation: redFlag ? getFitMatrix(input.bikeType)[input.area].escalation : null,
  };
}

const SYSTEM_PROMPT = `You are a road-cycling bike-fit triage assistant. Answer ONLY with a JSON object of shape:
{"hypotheses":[{"rank":1,"text":string,"zone":"saddle"|"cockpit"|"drivetrain"|"wheels_brakes"}],
 "adjustments":[{"parameter":string,"zone":string,"target":number,"min":number,"max":number,"unit":"mm"|"deg"|"bar"|"clicks","direction":string,"rationale":string}],
 "affectedZones":[zone],"testProtocol":${JSON.stringify(TEST_PROTOCOL)},"redFlag":boolean,"escalation":string|null}
Ground every hypothesis and adjustment in the provided rules. Allowed parameters with units and single-step bounds: ${JSON.stringify(PARAMETER_RULES)}.
Allowed directions: raise, lower, forward, rearward, shorten, level, rotate_up, decrease, loosen.`;

export async function diagnoseFit(input: DiagnoseFitRequest, llm?: LlmClient): Promise<DiagnoseFitResponse> {
  if (llm) {
    try {
      const raw = await llm(
        SYSTEM_PROMPT,
        JSON.stringify({ rider: input, rules: getFitMatrix(input.bikeType)[input.area], testProtocol: protocolFor(input) }),
      );
      const parsed = FitDiagnosisBodySchema.parse(JSON.parse(raw));
      return DiagnoseFitResponseSchema.parse({ ...guardDiagnosis(parsed, input), source: 'ai' });
    } catch (err) {
      console.warn('[diagnose-fit] AI path failed, using deterministic engine:', (err as Error).message);
    }
  }
  return DiagnoseFitResponseSchema.parse({ ...deterministicDiagnosis(input), source: 'deterministic' });
}
