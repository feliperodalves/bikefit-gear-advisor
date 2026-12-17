import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIT_MATRIX, TEST_PROTOCOL, type BikeZone, type DiagnoseFitResponse, type DiscomfortArea } from '@bikefit/shared';
import { formatAdjustment } from './FitTriage';
import { openShowroom } from '../test/showroom';

function response(area: DiscomfortArea, redFlag = false): DiagnoseFitResponse {
  const row = FIT_MATRIX[area];
  return {
    hypotheses: row.hypotheses.map((h, i) => ({ rank: i + 1, ...h })).reverse(), // out of order on purpose
    adjustments: row.adjustments,
    affectedZones: [...new Set(row.adjustments.map((a) => a.zone))],
    testProtocol: { ...TEST_PROTOCOL },
    redFlag,
    escalation: redFlag ? row.escalation : null,
    source: 'deterministic',
  };
}

function mockFetch(body: unknown) {
  const fn = vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(body) });
  vi.stubGlobal('fetch', fn);
  return fn;
}

async function fill(area: string, onset: string, position: string, flags: string[] = []) {
  const user = userEvent.setup();
  openShowroom(['road']);
  await user.click(screen.getByRole('tab', { name: 'Fit Triage' }));
  if (area) await user.selectOptions(screen.getByLabelText(/^Discomfort area/), area);
  await user.type(screen.getByLabelText(/^Onset \(minutes into ride\)/), onset);
  await user.selectOptions(screen.getByLabelText('Riding position'), position);
  for (const f of flags) await user.click(screen.getByLabelText(f));
  await user.click(screen.getByRole('button', { name: 'Run triage' }));
  return user;
}

const hotspot = (zone: BikeZone) => document.querySelector<HTMLButtonElement>(`button[data-zone="${zone}"][aria-pressed]`)!;

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('FitTriage form state', () => {
  it('shows inline errors and sends no request with no area and a negative onset', async () => {
    const fetchFn = mockFetch(response('anterior_knee'));
    await fill('', '-5', 'hoods');
    expect(screen.getByLabelText(/^Discomfort area/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^Onset \(minutes into ride\)/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/expected number to be >=0/)).toBeInTheDocument();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('shows an API-unreachable error when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await fill('anterior_knee', '90', 'climbing');
    expect(await screen.findByRole('alert')).toHaveTextContent(/API unreachable/);
  });
});

describe('FitTriage result state', () => {
  it('anterior_knee / 90 / climbing renders ranked hypotheses, unit-labelled cards and protocol', async () => {
    const fetchFn = mockFetch(response('anterior_knee'));
    const user = await fill('anterior_knee', '90', 'climbing');
    expect(JSON.parse(fetchFn.mock.calls[0][1].body)).toMatchObject({ area: 'anterior_knee', onsetMinutes: 90, position: 'climbing' });

    const hyps = within(await screen.findByRole('list', { name: 'Hypotheses' })).getAllByRole('listitem');
    expect(hyps.map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^Saddle too low/),
      expect.stringMatching(/^Saddle too far forward/),
      expect.stringMatching(/^Cleats positioned too far forward/),
    ]);
    expect(screen.getByText(/Deterministic rules engine/)).toBeInTheDocument();
    expect(screen.getByText(/2–3 rides of 30–60 km/)).toBeInTheDocument();
    expect(screen.getByText(/one variable at a time/i)).toBeInTheDocument();
    expect(screen.queryByText(/before changing anything else/)).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Affected zones flagged, top hypothesis zone selected → list filtered to it.
    expect(hotspot('saddle')).toHaveAttribute('data-state', 'warning');
    expect(hotspot('drivetrain')).toHaveAttribute('data-state', 'warning');
    expect(hotspot('cockpit')).toHaveAttribute('data-state', 'healthy');
    expect(hotspot('saddle')).toHaveAttribute('aria-pressed', 'true');
    const cards = () => within(screen.getByRole('list', { name: 'Adjustments' })).getAllByRole('button').map((b) => b.textContent);
    expect(cards()).toEqual([
      expect.stringContaining('Raise saddle +3 to +5 mm'),
      expect.stringContaining('Move saddle rearward +3 to +5 mm'),
    ]);

    await user.click(hotspot('drivetrain'));
    expect(cards()).toEqual([expect.stringContaining('Move cleats rearward +2 to +3 mm')]);

    await user.click(hotspot('cockpit')); // no adjustments there → show all
    expect(cards()).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(hotspot('cockpit')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    await user.click(screen.getByText('Shift cleats rearward by 2–3 mm.'));
    expect(hotspot('drivetrain')).toHaveAttribute('aria-pressed', 'true');
  });

  it('formats deg, bar and clicks adjustments with their own unit', () => {
    const [tilt, , pressure] = FIT_MATRIX.hands.adjustments;
    expect(formatAdjustment(tilt)).toBe('Tilt saddle nose 0° to −1.5°');
    expect(formatAdjustment(pressure)).toBe('Lower pressure −0.35 to −0.7 bar (5–10 psi)');
    expect(formatAdjustment(FIT_MATRIX.feet.adjustments[1])).toBe('Loosen shoe dial 1–2 clicks');
    for (const a of [tilt, pressure, FIT_MATRIX.feet.adjustments[1]]) expect(formatAdjustment(a)).not.toMatch(/mm/);
    expect(formatAdjustment(FIT_MATRIX.neck.adjustments[1])).toBe('Shorten stem −10 mm');
  });
});

describe('FitTriage red-flag state', () => {
  it('renders the rose escalation banner above de-emphasized adjustments', async () => {
    const fetchFn = mockFetch(response('anterior_knee', true));
    await fill('anterior_knee', '90', 'climbing', ['Acute joint swelling']);
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).redFlags).toEqual(['swelling']);

    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent(FIT_MATRIX.anterior_knee.escalation);
    const list = screen.getByRole('list', { name: 'Adjustments' });
    expect(banner.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list).toHaveClass('opacity-50');
    expect(hotspot('saddle')).toHaveAttribute('data-state', 'critical');
  });
});
