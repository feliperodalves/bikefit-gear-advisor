# BikeFit & Gear Maintenance Advisor

> *An AI-first road cycling advisor that triages riding discomfort into safe millimeter micro-adjustments and predicts drivetrain, tire, and brake wear to generate personalized pre-race readiness checklists.*

---

## Overview

**BikeFit & Gear Maintenance Advisor** combines biomechanical bike-fit triage with preventive mechanical wear tracking for road cyclists. Built with an AI-first structured diagnostic engine and deterministic metric guardrails, it translates rider feedback and ride conditions into actionable, safety-checked setup recommendations.

### Key Capabilities

- **Interactive Road Bike Telemetry SVG (`RoadBikeDiagram`):** Clickable hotspot zones (`saddle`, `cockpit`, `drivetrain`, `wheels_brakes`) dynamically reflect health and diagnostic states (**emerald** healthy, **amber** warning, **rose** critical) and sync bidirectionally with active triage and maintenance panels.
- **Biomechanical Bike Fit Triage:** Maps pain location (lower back, neck/trapezius, hands/ulnar, anterior knee, posterior knee, foot hotspots), onset timing, riding position (hoods, drops, climbing), and optional current measurements into ranked root-cause hypotheses, safe millimeter micro-adjustments, incremental test-ride protocols, and medical red-flag warnings.
- **Predictive Component Wear Tracker:** Computes effective component wear (`km`) using real-world terrain and weather multipliers (`1.0x` dry tarmac, `1.2x` hilly/high-torque climbing, `1.5x` wet/gritty roads) across chains, cassettes, chainrings, front/rear road tires, disc brake pads, cables/hydraulic bleed, and handlebar tape.
- **Pre-Race & Gran Fondo Readiness Copilot:** Evaluates safety-critical blockers (`< 85%` wear threshold), drivetrain efficiency tasks, and event-specific front/rear tire pressures (`bar` and `psi`) based on distance, elevation gain, expected weather, tire width (`25` / `28` / `30` / `32 mm`), and rider + bike system weight.

---

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide Icons, custom interactive SVG road bike diagram
- **Backend:** Node.js, Express, TypeScript, Zod (strict runtime schema validation for all AI and deterministic responses)
- **Diagnostic & Readiness API:**
  - `POST /api/diagnose-fit` — Structured biomechanical triage with deterministic metric bounds and fallback support
  - `POST /api/pre-race-checklist` — Event readiness evaluation and dual-unit (`bar` / `psi`) tire pressure calculator

---

## Domain & Safety Guardrails

1. **Metric-First Precision:** All internal calculations use metric units (`mm` for fit adjustments, `km` for distances and effective wear, `kg` for system weight, and dual `bar` / `psi` display for tire pressures).
2. **Bounded Micro-Adjustments:** Single-step adjustments never exceed `±5 mm` for saddle height, setback, or cleats, and `±10 mm` for stem height/spacers or length.
3. **Incremental Field Testing & Red Flags:** Adjustments must be tested one variable at a time across **2–3 rides of 30–60 km**. Reports of numbness, radiating tingling, or acute joint pain immediately surface red-flag medical/professional bike-fitter escalation alerts.
4. **Strict Schema Validation:** All AI outputs are validated via Zod contracts—never raw unparsed markdown blobs—with deterministic mock/fallback support when no external LLM API key is configured.

---

## Milestone 1 Architecture (Chiron Work Orders)

- **WO-1 — Core Engine & AI Schema:** TypeScript domain models, Zod contracts, effective-wear & tire-pressure calculators, Express diagnostic endpoints, and unit tests.
- **WO-2 — Interactive SVG Road Bike Diagram:** `RoadBikeDiagram` component with selectable zones and bidirectional status synchronization.
- **WO-3 — Bike Fit Triage UI:** Symptom intake flow, ranked biomechanical hypotheses, millimeter adjustment cards, test-ride protocol, and red-flag alerts.
- **WO-4 — Gear Wear Tracker & Pre-Race Copilot:** Pre-populated road bike seed profile, ride logger with weather/terrain multipliers, component health bars, and Gran Fondo checklist generator.

## Milestone 2 — 3D Garage & Road/MTB Fleet

- **3D Garage:** a single persistent WebGL canvas (`three` + `@react-three/fiber` + `@react-three/drei`) showing a 4-bay garage, with offline procedural lighting and an accessible DOM fallback when WebGL is unavailable.
- **Up to 4 bikes, Road or MTB:** each bike keeps its own rides, wear, setup (system weight, tire width, tubeless/clincher) and last fit result in `localStorage`.
- **360° Showroom (`#/bike/:id`):** turntable with `+` zone pins, an 8-component wear strip (`Bar tape` on Road, `Handlebar grips` on MTB), the Equipment & Pre-Ride Copilot (Road `25–32 mm` / MTB `2.2"–2.5"` tires) and Fit Triage (Road `hoods / drops / climbing`, MTB `seated / technical climb / descending`).
- **Dark / Light theme:** Black & Gold design system, dark by default.
- **Tripo `.glb` models:** `/models/road-bike.glb` and `/models/mountain-bike.glb`, Meshopt-compressed, auto-normalised to rest at `y = 0`.

Configuration is optional: copy `.env.example` to `.env` to set `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` or `PORT` (default `3001`).

---

## Local Development

Once Milestone 1 scaffolding is generated on `develop`:

```bash
# Install dependencies
npm install

# Run unit tests (wear multipliers, Zod schemas & calculators)
npm test

# Start development server (Express API on :3001 + Vite client on :5173, /api proxied)
npm run dev

# Type-check all workspaces
npm run typecheck
```

### Workspaces

- `shared/` — domain rules transcribed from `docs/biomechanics-and-maintenance-rules.md` (`rules.ts`), Zod contracts (`schemas.ts`), wear calculator (`wear.ts`), tire-pressure calculator (`tirePressure.ts`). Imported by client and server.
- `server/` — Express API (`POST /api/diagnose-fit`, `POST /api/pre-race-checklist`). Invalid input returns HTTP 400 with the Zod `issues`.
- `client/` — React + Vite + Tailwind app shell.

### Environment variables (all optional)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `LLM_API_KEY` | — | Enables the AI diagnostic path. Without it, the deterministic engine answers. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible `/chat/completions` endpoint. |
| `LLM_MODEL` | `gpt-4o-mini` | Model name sent to that endpoint. |
| `PORT` | `3001` | API port (also used by the Vite proxy). |

### Diagnostic fallback behaviour

`POST /api/diagnose-fit` asks the LLM for structured JSON grounded in the matching matrix row only when `LLM_API_KEY` is set. The reply is parsed with Zod and then passed through a deterministic guard: every adjustment is clamped to its single-step bounds (±5 mm saddle height/setback/cleat, ±10 mm stem height/length, saddle tilt 0° to −1.5°, bar rotation ±3°, front pressure 0 to −0.7 bar, shoe closure ±2 clicks), the 2–3 rides × 30–60 km protocol is forced, and `redFlag` is forced on (with the doc's escalation text) whenever the rider reports a red-flag symptom. If there is no key, the call fails, the JSON is malformed or schema-invalid, or a unit contradicts the rules, the deterministic rules engine answers instead. Every response carries `source: 'ai' | 'deterministic'`. The pre-race checklist is always deterministic.

### Wear and tire-pressure rules

- Effective km = distance × multiplier. Hilly 1.2x (chain, cassette, chainrings, brake pads); wet 1.5x (chain, cassette, brake pads, bearings). Hilly + wet takes the **max** per component, never the product.
- Readiness: brake pads (safety blocker) and chain (drivetrain) pass only while effective km < 85% of the critical threshold.
- Tire pressure (the rules doc lists inputs, not a formula): `bar = 3.75 × systemWeightKg × split / tireWidthMm` with a 45/55 front/rear split, −0.2 bar tubeless, −0.3 bar wet, clamped to 3.5–7.5 bar and rounded to 0.05 bar. `psi = bar × 14.5038`, display only. 75 kg on 28 mm clinchers in the dry gives 4.5 / 5.5 bar.

---

## Context & Knowledge Base

Domain rules, Chiron Architect prompts, Custom Builder Agent specifications (`Cycling-Domain-Builder`), and Work Order definitions are maintained in the companion context repository: [`bikefit-gear-advisor-context`](https://github.com/feliperodalves/bikefit-gear-advisor-context).
