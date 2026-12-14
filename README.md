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

---

## Local Development

Once Milestone 1 scaffolding is generated on `develop`:

```bash
# Install dependencies
npm install

# Run unit tests (wear multipliers, Zod schemas & calculators)
npm test

# Start development server
npm run dev
```

---

## Context & Knowledge Base

Domain rules, Chiron Architect prompts, Custom Builder Agent specifications (`Cycling-Domain-Builder`), and Work Order definitions are maintained in the companion context repository: [`bikefit-gear-advisor-context`](https://github.com/feliperodalves/bikefit-gear-advisor-context).
