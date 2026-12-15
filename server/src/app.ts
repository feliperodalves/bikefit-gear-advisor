import express, { type Request, type Response } from 'express';
import type { ZodSchema, ZodTypeDef } from 'zod';
import { DiagnoseFitRequestSchema, PreRaceRequestSchema } from '@bikefit/shared';
import { diagnoseFit } from './diagnoseFit';
import type { LlmClient } from './llm';
import { preRaceChecklist } from './preRace';

function parseOr400<T>(schema: ZodSchema<T, ZodTypeDef, unknown>, req: Request, res: Response): T | undefined {
  const result = schema.safeParse(req.body);
  if (result.success) return result.data;
  res.status(400).json({ error: 'Invalid request', issues: result.error.issues });
  return undefined;
}

export function createApp(llm?: LlmClient) {
  const app = express();
  app.use(express.json());

  app.post('/api/diagnose-fit', async (req, res) => {
    const input = parseOr400(DiagnoseFitRequestSchema, req, res);
    if (input) res.json(await diagnoseFit(input, llm));
  });

  app.post('/api/pre-race-checklist', (req, res) => {
    const input = parseOr400(PreRaceRequestSchema, req, res);
    if (input) res.json(preRaceChecklist(input));
  });

  return app;
}
