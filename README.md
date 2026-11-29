# 🌫️ VayuSense — Urban Air Quality Assistant

> **Challenge 06.** A smart, context-aware GenAI assistant that helps families and communities navigate
> severe winter smog: personalized **low-emission daily routines**, **indoor air quality hacks**
> and **sustainable swaps with clear, quantified impact** — built end-to-end on the Google stack.

[![CI](https://img.shields.io/badge/CI-lint%20%7C%20typecheck%20%7C%20test%20%7C%20build-2dd4bf)](.github/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)](tsconfig.base.json)
[![Tailwind](https://img.shields.io/badge/Tailwind-3.4-38bdf8)](apps/web/tailwind.config.js)
[![License: MIT](https://img.shields.io/badge/License-MIT-green)](LICENSE)

---

## Chosen Vertical

**Urban Sustainability & Public Health — Climate-Resilient Household & Community Air Quality Assistant**

Severe winter smog (AQI 400+) affects households differently depending on who they are protecting and how they travel. VayuSense is designed around **six distinct personas** whose constraints drive every decision across the dashboard, AI assistant, and routine planner:

1. **Family with kids** (`family_kids`) — school-run timing, child-sized N95 fit, indoor play alternatives.
2. **Elderly members** (`elderly`) — strict morning/evening inversion avoidance, gentle indoor mobility, respiratory vigilance.
3. **Asthma / respiratory** (`asthma`) — strict exposure control, HEPA CADR sizing, trigger avoidance, and medical escalation rails.
4. **Daily commuter** (`commuter`) — mode-shift routing (cycle for short trips, metro/bus for longer ones), in-cabin recirculation, quantified CO₂e & PM2.5 savings.
5. **Outdoor worker** (`outdoor_worker`) — shift timing, N95/FFP2 seal discipline, clean-air break placement.
6. **School administrator** (`school_admin`) — campus-wide indoor recess policy, DIY Corsi-Rosenthal classroom purifiers, anti-idling drop-off zones, parent advisories.

---

## Approach and Logic

Generic air-quality dashboards show a single number and tell everyone to "stay inside." VayuSense combines **real-time environmental state** with **household context** in a shared decision layer (`packages/shared`):

1. **CPCB Index Aggregation (`packages/shared/src/aqi.ts`)**
   - Converts raw pollutant readings (µg/m³ and ppb) into the official **Indian CPCB National Air Quality Index** via breakpoint linear interpolation (`Good` 0–50, `Satisfactory` 51–100, `Moderate` 101–200, `Poor` 201–300, `Very Poor` 301–400, `Severe` 401–500) and identifies the dominant pollutant.
2. **Multi-Factor Decision Engine (`packages/shared/src/decisionEngine.ts` + `apps/functions/src/services/gemini.ts`)**
   - **Severity gating**: At AQI ≤ 100, cross-ventilation and outdoor movement are encouraged; at 101–200, prolonged exertion is limited for sensitive groups; at > 200, workouts move indoors and N95s are recommended; at > 300, windows stay sealed, CADR targets scale from 3 ACH to 4 ACH, and outdoor cardio is prohibited.
   - **Commute mode-shift logic**: `commuteKm === 0` optimizes indoor cooking/composting savings; `1–3 km` recommends cycling/walking on low-traffic side streets (`car-to-cycle`); `> 3 km` recommends metro/bus (`car-to-metro`) with exact weekly CO₂e and PM2.5 math from `packages/shared/src/impact.ts`.
   - **Household & sensitivity scaling**: `householdSize` scales cooking and composting savings; `sensitivities` (e.g., Asthma, Young children, Elderly, Dust allergy) inject targeted symptom/filtration checks.
   - **Structured output & contract enforcement**: Gemini responses use `responseMimeType: 'application/json'` + `responseSchema`, validated by shared Zod schemas (`dailyRoutineSchema`, `chatResponseSchema`) with an automatic low-temperature repair retry on schema drift.
3. **Safety & Prompt-Injection Rails**
   - Profile fields interpolated into prompts are sanitized against control characters/newlines (`prompts.ts`).
   - Both Gemini instructions and the deterministic decision engine refuse prompt-injection/system-prompt-exfiltration attempts and immediately escalate red-flag symptoms (chest pain, severe breathlessness, bluish lips) to emergency medical care (`112` / `102`), clarifying that VayuSense is a lifestyle assistant, not a doctor.

---

## How the Solution Works

```
React 18 PWA (apps/web — Vite, Tailwind 3.4, Zustand, React.lazy)
   │  Household context (persona, city, commuteKm, householdSize, sensitivities)
   │  Firebase SDK: Auth · Firestore · App Check · Remote Config · FCM · Analytics
   │  Maps JS + Places · GA4 gtag · web-vitals · Workbox SW
   ▼
/api ── Firebase Hosting rewrite ──► Express API (apps/functions: Cloud Functions 2nd gen / Cloud Run)
   │  Helmet · CORS · 64 KB cap · IP rate limits (120/min read, 20/min GenAI) · App Check · Auth · Zod
   ├─ Gemini (@google/genai: AI Studio or Vertex AI) ── structured JSON ── Zod validation ── repair retry
   ├─ Google Air Quality API ── ppb→µg/m³ conversion ── CPCB AQI ── Firestore 15-min TTL cache
   ├─ Cloud Natural Language sentiment · Cloud Translation (Hindi) · reCAPTCHA Enterprise
   └─ Cloud Scheduler (hourly) ── AQI ≥ 401 ── FCM multicast alerts
@vayusense/shared ── CPCB breakpoints · impact math · Zod contracts · deterministic decision engine
```

- **Live & Zero-Key Demo Parity**: When API credentials are configured, every service calls the live Google Cloud / Maps / Firebase APIs. When keys are absent (or when built with `VITE_STATIC_DEMO=1`), `@vayusense/shared` powers the exact same CPCB AQI calculations, context-aware decision engine, lexicon sentiment triage, and Hindi advisories deterministically so every feature is testable without external secrets.

---

## Assumptions Made

- **Regional standard**: Health bands and sub-index interpolation follow the **CPCB (India) National AQI** 24-hour/8-hour guidelines, and winter inversion peaks are modeled around `06:00–10:00` and `18:00–23:00` local time.
- **Emission & CADR planning estimates**: Swap emission factors in `packages/shared/src/impact.ts` are conservative planning estimates derived from CEEW/TERI transport studies and IPCC AR6 GWP100; room purifier CADR sizing assumes a default 3 m ceiling height and targets 3 ACH (AQI ≤ 300) or 4 ACH (AQI > 300).
- **Non-medical scope**: VayuSense provides exposure-reduction and sustainability guidance only; it is not a medical device and never diagnoses or prescribes.
- **Demo-mode security posture**: Unconfigured local/demo environments relax App Check/Auth/reCAPTCHA gates for frictionless evaluation; production deployments enforce fail-closed App Check, reCAPTCHA Enterprise (score ≥ 0.5), and owner-scoped Firestore rules (`firestore.rules`).

---

## ✨ Features

| Area | What you get |
| --- | --- |
| Dashboard | Animated AQI gauge, active persona switcher, CPCB pollutant sub-indices, 24-h forecast chart, health advisory (EN/हिंदी), best ventilation window |
| AI Assistant | Persona-tailored Gemini chat with quantitative swap & CADR sizing, suggestion chips, safety rails, prompt-injection resistance |
| Daily routines | Structured-output low-emission day plans adapting to persona, AQI band, commute distance, household size, and health sensitivities |
| Air map | Google Maps ward-level AQI overlay + Places search; deterministic SVG heatmap in demo mode |
| Indoor air | Effectiveness-rated hacks, interactive room CADR calculator, DIY Corsi-Rosenthal purifier guide, live ventilation advisor |
| Swaps | 7-swap catalog with auditable emission factors, live impact calculator, persistent household ledger |
| Community | Filterable pollution report feed + submission (reCAPTCHA Enterprise + sentiment triage) |
| Alerts | Hourly Cloud Scheduler sweep → FCM multicast at AQI ≥ 401 |
| PWA | Workbox service worker: offline shell, API network-first caching, Maps tile caching |

## 🚀 Quickstart (zero keys required)

```bash
npm install
npm run build -w @vayusense/shared   # domain layer first
npm run dev                          # web (5173) + API (8080) together
```

Open `http://localhost:5173`. Add credentials to `.env` / `apps/web/.env.local` (see `.env.example`) to enable live Gemini, Google Air Quality, Maps, Cloud Translation, Natural Language, Firebase, and reCAPTCHA Enterprise.

```bash
npm test          # unit, HTTP API integration, and component tests across all workspaces
npm run smoke     # 11 live API checks (start the API first with `npm run dev:api`)
npm run lint      # ESLint 9 flat config + react-hooks
npm run typecheck # strict TypeScript across all packages
npm run build     # shared → functions → web (production bundle + PWA)
```

Details: [ARCHITECTURE.md](ARCHITECTURE.md) · [API reference](docs/API.md) ·
[Security model](docs/SECURITY.md) · [Deployment guide](docs/DEPLOYMENT.md) ·
[Google stack deep-dive](docs/GOOGLE_STACK.md)

## 📁 Repository layout

```
├── apps/
│   ├── web/          # React PWA — pages, components, hooks, Firebase/Maps/GA4 libs
│   └── functions/    # Express API — Gemini, Air Quality, sentiment, FCM; Functions + Cloud Run
├── packages/shared/  # CPCB AQI science, emission-impact engine, decision engine, Zod contracts
├── docs/             # API, security, deployment, Google stack
├── firebase.json · firestore.rules · storage.rules · cloudbuild.yaml · Dockerfile
└── .github/workflows/ci.yml · lighthouserc.json
```

## 📄 License

MIT — see [LICENSE](LICENSE).
