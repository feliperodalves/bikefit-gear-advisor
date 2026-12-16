import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { DiagnoseFitResponseSchema, FIT_MATRIX, PSI_PER_BAR, PreRaceResponseSchema, ZoneSchema } from '@bikefit/shared';
import { createApp } from './app';
import type { LlmClient } from './llm';

vi.spyOn(console, 'warn').mockImplementation(() => {});

const knee = { area: 'anterior_knee', onsetMinutes: 90, position: 'climbing' };

const MM_CAPS: Record<string, number> = { saddle_height: 5, saddle_setback: 5, cleat_position: 5, stem_height: 10, stem_length: 10 };

function expectBounded(body: ReturnType<typeof DiagnoseFitResponseSchema.parse>) {
  for (const a of body.adjustments) {
    if (a.unit !== 'mm') continue;
    const cap = MM_CAPS[a.parameter];
    for (const v of [a.target, a.min, a.max]) expect(Math.abs(v)).toBeLessThanOrEqual(cap);
  }
}

/** A valid AI body for anterior knee with no red flag. */
const aiBody = (overrides: Record<string, unknown> = {}) => ({
  hypotheses: [{ rank: 1, text: 'Saddle too low', zone: 'saddle' }],
  adjustments: [
    { parameter: 'saddle_height', zone: 'saddle', target: 12, min: 10, max: 12, unit: 'mm', direction: 'raise', rationale: 'Raise saddle.' },
    { parameter: 'stem_height', zone: 'cockpit', target: 15, min: 15, max: 15, unit: 'mm', direction: 'raise', rationale: 'Raise stem.' },
  ],
  affectedZones: ['saddle', 'cockpit'],
  testProtocol: { ridesMin: 2, ridesMax: 3, rideKmMin: 30, rideKmMax: 60, oneVariableAtATime: true, instructions: 'x' },
  redFlag: false,
  escalation: null,
  ...overrides,
});
const mockLlm = (content: string): LlmClient => async () => content;

describe('POST /api/diagnose-fit (deterministic)', () => {
  it('anterior knee / 90 min / climbing returns a bounded, doc-ranked diagnosis', async () => {
    const res = await request(createApp()).post('/api/diagnose-fit').send(knee);
    expect(res.status).toBe(200);
    const body = DiagnoseFitResponseSchema.parse(res.body);
    expect(body.source).toBe('deterministic');
    expect(body.hypotheses.map((h) => h.text)).toEqual(FIT_MATRIX.anterior_knee.hypotheses.map((h) => h.text));
    expect(body.hypotheses.map((h) => h.rank)).toEqual([1, 2, 3]);
    expect(body.adjustments.length).toBeGreaterThan(0);
    for (const a of body.adjustments) expect(a.unit).toBeDefined();
    expectBounded(body);
    for (const z of body.affectedZones) expect(ZoneSchema.options).toContain(z);
    expect(body.testProtocol).toMatchObject({ ridesMin: 2, ridesMax: 3, rideKmMin: 30, rideKmMax: 60, oneVariableAtATime: true });
    expect(body.redFlag).toBe(false);
    expect(body.escalation).toBeNull();
  });

  it('red-flag symptom returns redFlag with the doc escalation text', async () => {
    const res = await request(createApp()).post('/api/diagnose-fit').send({ ...knee, area: 'lower_back', redFlags: ['numbness'] });
    expect(res.body.redFlag).toBe(true);
    expect(res.body.escalation).toBe(FIT_MATRIX.lower_back.escalation);
  });

  it.each([
    [{ ...knee, area: 'shoulder' }],
    [{ ...knee, position: 'aero' }],
    [{ ...knee, redFlags: ['headache'] }],
  ])('invalid input → 400 with Zod issues', async (payload) => {
    const res = await request(createApp()).post('/api/diagnose-fit').send(payload);
    expect(res.status).toBe(400);
    expect(res.body.issues.length).toBeGreaterThan(0);
  });
});

describe('POST /api/diagnose-fit (AI path + guard)', () => {
  it('clamps +12 mm saddle to +5 and +15 mm stem to +10', async () => {
    const res = await request(createApp(mockLlm(JSON.stringify(aiBody())))).post('/api/diagnose-fit').send(knee);
    const body = DiagnoseFitResponseSchema.parse(res.body);
    expect(body.source).toBe('ai');
    expect(body.adjustments.find((a) => a.parameter === 'saddle_height')?.target).toBe(5);
    expect(body.adjustments.find((a) => a.parameter === 'stem_height')?.target).toBe(10);
    expectBounded(body);
  });

  it('forces redFlag when the rider reports a red flag even if AI says false', async () => {
    const res = await request(createApp(mockLlm(JSON.stringify(aiBody()))))
      .post('/api/diagnose-fit')
      .send({ ...knee, redFlags: ['radiating_pain'] });
    expect(res.body.source).toBe('ai');
    expect(res.body.redFlag).toBe(true);
    expect(res.body.escalation).toBe(FIT_MATRIX.anterior_knee.escalation);
  });

  it.each([
    ['malformed JSON', mockLlm('{"hypotheses": [')],
    ['schema-invalid JSON', mockLlm(JSON.stringify(aiBody({ redFlag: 'no' })))],
    ['unit mismatch', mockLlm(JSON.stringify(aiBody({ adjustments: [{ ...aiBody().adjustments[0], unit: 'deg' }] })))],
    ['provider failure', (async () => { throw new Error('boom'); }) as LlmClient],
  ])('%s falls back to the deterministic engine', async (_name, llm) => {
    const res = await request(createApp(llm)).post('/api/diagnose-fit').send(knee);
    expect(res.status).toBe(200);
    const body = DiagnoseFitResponseSchema.parse(res.body);
    expect(body.source).toBe('deterministic');
    expectBounded(body);
  });
});

describe('POST /api/pre-race-checklist', () => {
  const payload = {
    components: { chain: 3100, cassette: 4000, chainrings: 8000, tire_front: 2000, tire_rear: 2500, brake_pads: 2700, cables: 3000, bar_tape: 3000 },
    systemWeightKg: 75,
    tireWidthMm: 28,
    tireSetup: 'clincher',
    event: { distanceKm: 160, elevationGainM: 2200, expectedWeather: 'dry' },
  };

  it('flags the chain (3100/3500 > 85%) and brake pads (2700/3000) as failing; returns pressures and a prioritized list', async () => {
    const res = await request(createApp()).post('/api/pre-race-checklist').send(payload);
    expect(res.status).toBe(200);
    const body = PreRaceResponseSchema.parse(res.body);

    const chain = body.drivetrainTasks.find((t) => t.id === 'chain')!;
    expect(chain.status).toBe('fail');
    const pads = body.safetyBlockers.find((t) => t.id === 'brake_pads')!;
    expect(pads.status).toBe('fail');
    expect(pads.priority).toBe(1);
    expect(body.ready).toBe(false);

    const { front, rear } = body.tirePressure;
    expect(front.bar).toBeLessThan(rear.bar);
    expect(front.psi).toBeCloseTo(front.bar * PSI_PER_BAR, 6);
    expect(rear.psi).toBeCloseTo(rear.bar * PSI_PER_BAR, 6);

    expect(body.checklist[0].id).toBe('brake_pads');
    const prios = body.checklist.map((t) => t.priority);
    expect(prios).toEqual([...prios].sort((a, b) => a - b));
  });

  it('passes chain and pads below 85%', async () => {
    const res = await request(createApp())
      .post('/api/pre-race-checklist')
      .send({ ...payload, components: { ...payload.components, chain: 2900, brake_pads: 2500 } });
    expect(res.body.drivetrainTasks[0].status).toBe('pass');
    expect(res.body.safetyBlockers[0].status).toBe('pass');
  });

  it.each([
    [{ ...payload, tireWidthMm: 27 }],
    [{ ...payload, event: { ...payload.event, expectedWeather: 'gravel' } }],
    [{ ...payload, terrain: 'gravel' }],
  ])('invalid input → 400 with Zod issues', async (bad) => {
    const res = await request(createApp()).post('/api/pre-race-checklist').send(bad);
    expect(res.status).toBe(400);
    expect(res.body.issues.length).toBeGreaterThan(0);
  });
});

describe('MTB bikeType', () => {
  it('mtb hands / descending returns MTB hypotheses, bounded adjustments and the trail protocol', async () => {
    const res = await request(createApp()).post('/api/diagnose-fit').send({ bikeType: 'mtb', area: 'hands', onsetMinutes: 45, position: 'descending' });
    expect(res.status).toBe(200);
    const body = DiagnoseFitResponseSchema.parse(res.body);
    expectBounded(body);
    const tire = body.adjustments.find((a) => a.parameter === 'front_tire_pressure');
    expect(tire).toMatchObject({ min: -0.2, max: -0.1, unit: 'bar' });
    expect(body.hypotheses[0].text).toMatch(/trail/i);
    expect(body.testProtocol).toMatchObject({ rideKmMin: 15, rideKmMax: 30, oneVariableAtATime: true });
  });

  it('rejects mtb with a road position', async () => {
    const res = await request(createApp()).post('/api/diagnose-fit').send({ bikeType: 'mtb', area: 'hands', onsetMinutes: 45, position: 'hoods' });
    expect(res.status).toBe(400);
  });

  const preRace = {
    components: { chain: 100, cassette: 100, chainrings: 100, tire_front: 100, tire_rear: 100, brake_pads: 100, cables: 100, bar_tape: 100 },
    systemWeightKg: 85,
    tireSetup: 'tubeless',
    event: { distanceKm: 40, elevationGainM: 1200, expectedWeather: 'dry' },
  };

  it('rejects road with a 61 mm tire and mtb with a 28 mm tire', async () => {
    for (const body of [{ ...preRace, bikeType: 'road', tireWidthMm: 61 }, { ...preRace, bikeType: 'mtb', tireWidthMm: 28 }]) {
      const res = await request(createApp()).post('/api/pre-race-checklist').send(body);
      expect(res.status).toBe(400);
    }
  });

  it('mtb pre-race uses the trail pressure curve', async () => {
    const res = await request(createApp()).post('/api/pre-race-checklist').send({ ...preRace, bikeType: 'mtb', tireWidthMm: 61 });
    expect(res.status).toBe(200);
    const body = PreRaceResponseSchema.parse(res.body);
    expect(body.tirePressure.front.bar).toBeCloseTo(1.45, 2);
    expect(body.tirePressure.rear.bar).toBeCloseTo(1.95, 2);
  });
});
