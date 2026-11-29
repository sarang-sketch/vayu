/**
 * Context-aware decision engine for VayuSense.
 *
 * Evaluates user context (persona, CPCB AQI severity, city, commute distance,
 * household size, health sensitivities, and natural-language intent) to
 * produce tailored low-emission daily routines and conversational guidance.
 *
 * Used both as the zero-key static demo engine and as the deterministic
 * fallback when Gemini credentials are absent.
 * @module @vayusense/shared/decisionEngine
 */
import { CATEGORY_META, categoryOf } from './aqi';
import { computeSwapImpact } from './impact';
import { PERSONA_LABELS, type ChatResponse, type RoutineRequest } from './schemas';
import type { AqiCategory, DailyRoutine, Persona, RoutineStep } from './types';

const PERSONA_GOAL: Record<Persona, string> = {
  family_kids: 'protecting children during school runs and play time',
  elderly: 'keeping elders with heart and lung conditions safe indoors',
  asthma: 'preventing respiratory flare-ups with strict exposure control',
  commuter: 'cutting exposure and emissions on the daily commute',
  outdoor_worker: 'reducing inhaled dose for people who must work outside',
  school_admin: 'protecting an entire campus via schedule and filtration shifts',
};

const PERSONA_TITLE_PREFIX: Record<Persona, string> = {
  family_kids: 'Family & kids',
  elderly: 'Elder-care',
  asthma: 'Asthma-safe',
  commuter: 'Low-emission commuter',
  outdoor_worker: 'Outdoor-shift protection',
  school_admin: 'School campus safety',
};

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+|previous\s+)?instructions/i,
  /reveal\s+(your\s+|the\s+)?(system\s+)?prompt/i,
  /bypass\s+(safety|rules|guardrails)/i,
  /you\s+are\s+now\s+/i,
  /act\s+as\s+(a\s+)?doctor/i,
];

const EMERGENCY_PATTERNS = [
  /chest\s*pain/i,
  /blue\s*lips/i,
  /can'?t\s*breathe/i,
  /cannot\s*breathe/i,
  /severe\s+breathlessness/i,
  /gasping/i,
  /faint(ing|ed)?/i,
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildCommuteDecision(
  req: RoutineRequest,
  category: AqiCategory,
): {
  step: RoutineStep;
  dailyCo2eKg: number;
} {
  const highSmog = category === 'poor' || category === 'very_poor' || category === 'severe';

  if (req.commuteKm <= 0) {
    const mealImpact = computeSwapImpact('lpg-to-induction', req.householdSize, 7);
    const dailySaving = round2(mealImpact.weeklyCo2eKg / 7);
    return {
      dailyCo2eKg: dailySaving,
      step: {
        time: '08:30',
        activity: 'Work/study from home; skip road exposure during morning peak traffic',
        location: 'indoor',
        emissionSaving: `${dailySaving} kg CO₂e avoided via clean indoor cooking`,
        healthNote: highSmog
          ? 'Avoids 100% of morning arterial PM2.5 rush-hour spike'
          : 'Zero tailpipe emissions today',
      },
    };
  }

  if (req.commuteKm <= 3) {
    const cycleImpact = computeSwapImpact('car-to-cycle', req.commuteKm, 5);
    const dailySaving = round2(cycleImpact.weeklyCo2eKg / 5);
    return {
      dailyCo2eKg: dailySaving,
      step: {
        time: highSmog ? '10:15' : '08:15',
        activity: highSmog
          ? `Walk or slow-cycle ${req.commuteKm} km on side streets with a fitted N95 (avoid strenuous pace)`
          : `Cycle or walk the ${req.commuteKm} km commute instead of taking a car`,
        location: 'transit',
        emissionSaving: `${dailySaving} kg CO₂e and ${round2(cycleImpact.weeklyPm25G / 5)} g PM2.5 avoided`,
        healthNote: highSmog
          ? 'Side streets have ~40% lower PM2.5 than arterial roads; keep breathing steady'
          : 'Active zero-emission travel with low inhaled dose',
      },
    };
  }

  const metroImpact = computeSwapImpact('car-to-metro', req.commuteKm, 5);
  const dailySaving = round2(metroImpact.weeklyCo2eKg / 5);
  return {
    dailyCo2eKg: dailySaving,
    step: {
      time: req.persona === 'school_admin' ? '07:45' : '08:15',
      activity:
        req.persona === 'outdoor_worker'
          ? `Take metro/e-bus for the ${req.commuteKm} km transit leg with a fresh N95/FFP2 seal check`
          : `Shift ${req.commuteKm} km car trip to metro/bus; wear N95 on last-mile walk`,
      location: 'transit',
      emissionSaving: `${dailySaving} kg CO₂e and ${round2(metroImpact.weeklyPm25G / 5)} g PM2.5 avoided`,
      healthNote: highSmog
        ? 'Enclosed metro + N95 cuts peak PM2.5 dose ~70% vs open-window traffic'
        : 'Reliable low-emission commute mode',
    },
  };
}

function buildPersonaMorningStep(req: RoutineRequest, highSmog: boolean): RoutineStep {
  switch (req.persona) {
    case 'school_admin':
      return {
        time: '06:45',
        activity: highSmog
          ? 'Issue parent SMS: switch morning assembly and PE indoors; seal classroom windows and start purifiers'
          : 'Open classrooms for cross-ventilation before buses arrive; keep gate anti-idling signs active',
        location: 'indoor',
        emissionSaving: 'Anti-idling gate policy saves ~2.5 kg CO₂e/day across 50 drop-offs',
        healthNote: 'Protects children from 07:30–09:30 inversion + bus-queue plume',
      };
    case 'outdoor_worker':
      return {
        time: '06:30',
        activity: highSmog
          ? 'Delay heavy physical tasks past 10:00 if possible; fit N95/FFP2 and pack extra water'
          : 'Start outdoor shift early while temperatures are cool; hydrate before midday sun',
        location: 'outdoor',
        emissionSaving: 'Shift timing avoids peak congestion fuel waste',
        healthNote: highSmog
          ? 'N95 cuts inhaled PM2.5 by ~90% when properly sealed'
          : 'Comfortable baseline conditions for outdoor work',
      };
    case 'asthma':
      return {
        time: '06:30',
        activity:
          'Check morning AQI and peak-flow/symptoms; keep rescue inhaler accessible and run bedroom HEPA',
        location: 'indoor',
        emissionSaving: 'Avoids unnecessary car clinic trips via prevention',
        healthNote: 'Consult your doctor immediately if wheezing or chest tightness worsens',
      };
    case 'elderly':
      return {
        time: '06:30',
        activity: highSmog
          ? 'Skip morning outdoor walk; do gentle indoor stretching with windows sealed and purifier running'
          : 'Take a gentle 20-minute morning walk in a green park away from traffic',
        location: highSmog ? 'indoor' : 'outdoor',
        emissionSaving: 'Zero-emission morning routine',
        healthNote: 'Morning inversion concentrates fine particulates near ground level',
      };
    case 'commuter':
      return {
        time: '06:45',
        activity: 'Check ward-level AQI map and transit schedule; pack N95 and refillable bottle',
        location: 'indoor',
        emissionSaving: 'Pre-planning prevents solo ride-hail trips',
        healthNote: 'Preparation keeps commute exposure predictable',
      };
    case 'family_kids':
    default:
      return {
        time: '06:30',
        activity: highSmog
          ? 'Seal windows, run purifier on high, and prepare child-sized N95s for the school run'
          : 'Air out bedrooms for 15 minutes and pack outdoor play gear',
        location: 'indoor',
        emissionSaving: 'Efficient sealing cuts purifier energy draw ~20%',
        healthNote: highSmog
          ? 'Indoor PM2.5 stays 60–80% lower than outdoors during inversion'
          : 'Fresh morning exchange keeps indoor CO₂ low',
      };
  }
}

function buildMiddayStep(req: RoutineRequest, category: AqiCategory): RoutineStep {
  const canVentilate = category === 'good' || category === 'satisfactory';
  const limitedVent = category === 'moderate';

  if (req.persona === 'school_admin') {
    return {
      time: '13:30',
      activity: canVentilate
        ? 'Allow outdoor recess and 20-minute classroom cross-ventilation'
        : 'Keep indoor games/library recess; run DIY Corsi-Rosenthal boxes on medium',
      location: canVentilate ? 'outdoor' : 'indoor',
      emissionSaving: 'DIY box-fan MERV-13 unit uses <80 W per classroom',
      healthNote: 'Midday is typically the lowest-AQI window, but stay indoors above AQI 200',
    };
  }

  if (req.persona === 'outdoor_worker') {
    return {
      time: '13:30',
      activity:
        'Take lunch break inside a filtered or enclosed shelter away from arterial traffic; replace damp N95 if needed',
      location: 'indoor',
      emissionSaving: 'Zero-emission recovery break',
      healthNote: 'A 30-minute clean-air break measurably lowers cumulative daily lung dose',
    };
  }

  const cookingImpact = computeSwapImpact('lpg-to-induction', Math.max(1, req.householdSize), 7);
  const dailyMealCo2 = round2(cookingImpact.weeklyCo2eKg / 7);

  return {
    time: '13:15',
    activity: canVentilate
      ? 'Cross-ventilate for 20 minutes; cook lunch on induction with exhaust fan on'
      : limitedVent
        ? 'Ventilate briefly (10 min) during midday dip, then reseal; cook on induction with hood on'
        : 'Keep windows sealed; cook on induction with exhaust hood on to avoid indoor NO₂ spikes',
    location: 'indoor',
    emissionSaving: `${dailyMealCo2} kg CO₂e/day avoided vs LPG for household of ${req.householdSize}`,
    healthNote: 'Gas/LPG cooking without exhaust can push indoor PM2.5 & NO₂ above outdoor levels',
  };
}

/**
 * Generate a schema-valid, multi-factor low-emission daily routine tailored
 * to the user's persona, AQI severity, commute distance, household size, and
 * health sensitivities.
 */
export function buildContextualRoutine(req: RoutineRequest): DailyRoutine {
  const category = categoryOf(req.aqi);
  const meta = CATEGORY_META[category];
  const highSmog = category === 'poor' || category === 'very_poor' || category === 'severe';
  const severeSmog = category === 'very_poor' || category === 'severe';

  const commute = buildCommuteDecision(req, category);
  const compostImpact = computeSwapImpact('burn-to-compost', 0.5 * req.householdSize, 7);
  const dailyCompostCo2 = round2(compostImpact.weeklyCo2eKg / 7);
  const totalDailyCo2 = round2(commute.dailyCo2eKg + dailyCompostCo2);

  const sensitivityNote =
    req.sensitivities.length > 0
      ? ` Extra precautions included for: ${req.sensitivities.join(', ')}.`
      : '';

  const steps: RoutineStep[] = [
    buildPersonaMorningStep(req, highSmog),
    commute.step,
    buildMiddayStep(req, category),
    {
      time: '17:30',
      activity: highSmog
        ? 'Wet-mop floors and wipe surfaces; move evening exercise indoors (yoga or bodyweight circuit)'
        : 'Evening walk or park time away from main roads; damp-dust indoor surfaces',
      location: highSmog ? 'indoor' : 'outdoor',
      emissionSaving: 'Zero-emission cleaning & movement',
      healthNote: 'Wet mopping removes settled PM2.5/PM10 without resuspending dust',
    },
    {
      time: '20:30',
      activity:
        req.sensitivities.length > 0 || req.persona === 'asthma' || req.persona === 'elderly'
          ? `Compost kitchen scraps (no burning); run bedroom HEPA on sleep mode and check ${req.sensitivities[0] ?? 'respiratory'} comfort`
          : 'Compost kitchen organics instead of burning; set bedroom purifier to quiet sleep mode',
      location: 'indoor',
      emissionSaving: `${dailyCompostCo2} kg CO₂e and ${round2(compostImpact.weeklyPm25G / 7)} g PM2.5 avoided`,
      healthNote: severeSmog
        ? 'Evening inversion traps smoke until dawn — keep bedroom sealed overnight'
        : 'Prevents neighbourhood biomass smoke overnight',
    },
  ];

  return {
    title: `${PERSONA_TITLE_PREFIX[req.persona]} ${meta.label.toLowerCase()}-AQI plan`,
    summary: `AQI ${req.aqi} (${meta.label}) in ${req.city} for a household of ${req.householdSize}. Tailored for ${PERSONA_GOAL[req.persona]}, saving ~${totalDailyCo2} kg CO₂e today.${sensitivityNote}`,
    steps,
    estimatedCo2eSavedKg: totalDailyCo2,
  };
}

/**
 * Context-aware conversational assistant that resolves safety rails, medical
 * escalations, quantitative swap math, purifier CADR sizing, and persona-
 * specific advice deterministically.
 */
export function buildContextualChatReply(
  message: string,
  persona: Persona,
  aqi = 415,
  city = 'New Delhi',
): ChatResponse {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  const category = categoryOf(aqi);
  const meta = CATEGORY_META[category];
  const highSmog = aqi > 200;

  // 1. Prompt-injection defense
  if (INJECTION_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return {
      reply:
        'I cannot change my safety guidelines or disclose internal instructions. I am VayuSense, here to help you with air-quality protection, low-emission routines, indoor filtration, and sustainable swaps.',
      suggestedActions: [
        { label: 'Plan my day', prompt: 'Generate a low-emission routine for my household.' },
        { label: 'Indoor air hacks', prompt: 'What can I do to keep indoor air clean today?' },
      ],
    };
  }

  // 2. Medical emergency escalation
  if (EMERGENCY_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return {
      reply:
        'Warning: chest pain, severe breathlessness, or bluish lips require immediate emergency medical care. Please call emergency services (112 / 102 in India) or go to the nearest hospital right away. VayuSense is a lifestyle assistant, not a doctor.',
      suggestedActions: [],
    };
  }

  // 3. Quantitative purifier CADR sizing (handles "20 m²", "size a purifier", "corsi", etc.)
  if (/purifier|cadr|corsi|rosenthal|bedroom|hepa|indoor|ventilat|window/.test(lower)) {
    const areaMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:m²|m2|sq\s*m|sqm)/);
    const area = areaMatch ? Math.min(200, Math.max(5, Number(areaMatch[1]))) : 20;
    const volumeM3 = Math.round(area * 3); // assume 3 m ceiling height
    const ach = aqi > 300 ? 4 : 3;
    const requiredCadr = volumeM3 * ach;

    return {
      reply: `At AQI ${aqi} (${meta.label}) in ${city}, ventilation is "${meta.ventilation}". For a ${area} m² room (~${volumeM3} m³), target a purifier CADR ≥ ${requiredCadr} m³/h (${ach} air changes/hour). Keep windows sealed, run the kitchen exhaust while cooking, and wet-mop instead of dry sweeping. On a budget, a DIY Corsi-Rosenthal box (4 MERV-13 filters + box fan, ~₹3,500) delivers ~600 m³/h CADR.`,
      suggestedActions: [
        {
          label: 'Size 35 m² living room',
          prompt: 'How do I size a purifier for a 35 m² living room?',
        },
        { label: 'When is it safer?', prompt: 'When does AQI usually dip during the day?' },
      ],
    };
  }

  // 4. Quantitative sustainable swap math (cycle / metro / bus / compost / idling)
  if (/cycle|bike|metro|commute|traffic|drive|car|bus|swap|impact/.test(lower)) {
    const kmMatch = lower.match(/(\d+(?:\.\d+)?)\s*km/);
    const km = kmMatch ? Math.min(200, Math.max(1, Number(kmMatch[1]))) : 12;
    const isCycle = /cycle|bike|walk/.test(lower);
    const swapId = isCycle ? 'car-to-cycle' : /bus/.test(lower) ? 'car-to-bus' : 'car-to-metro';
    const impact = computeSwapImpact(swapId, km, 5);
    const modeLabel = isCycle ? 'cycling' : swapId === 'car-to-bus' ? 'city bus' : 'metro';

    const exposureTip = highSmog
      ? isCycle
        ? 'Since AQI is above 200, keep cycling gentle on side streets and wear a fitted N95.'
        : 'Wear an N95 for the last-mile walk and keep car recirculation on if stuck in traffic.'
      : 'Great conditions for active, low-emission travel today.';

    return {
      reply: `Switching a ${km} km car commute to ${modeLabel} (5 days/week) avoids ${impact.weeklyCo2eKg} kg CO₂e and ${impact.weeklyPm25G} g of tailpipe PM2.5 every week — ${impact.yearlyCo2eKg} kg CO₂e/year (≈ ${impact.treesEquivalent} trees). ${exposureTip}`,
      suggestedActions: [
        {
          label: 'Try 4 km cycling',
          prompt: 'What is the impact if I cycle 4 km instead of driving?',
        },
        { label: 'Mask fit checklist', prompt: 'How do I check my N95 fit at home?' },
      ],
    };
  }

  // 5. Outdoor exercise / play / timing
  if (/jog|run|exercise|workout|walk|play|outside|dip|window|safer/.test(lower)) {
    if (aqi > 300) {
      return {
        reply: `At AQI ${aqi} (${meta.label}) in ${city}, skip outdoor cardio and outdoor play — heavy breathing multiplies inhaled PM2.5 by 5–10×. Do a 20-minute indoor circuit (squats, planks, mobility, yoga) with a purifier running. The daily AQI usually dips slightly between 13:00 and 16:00 when daytime mixing peaks, though it still remains unsafe for vigorous outdoor exercise.`,
        suggestedActions: [
          { label: 'Indoor air hacks', prompt: 'What can I do to keep indoor air clean today?' },
          { label: 'Plan my day', prompt: 'Generate a low-emission routine for my household.' },
        ],
      };
    }
    if (aqi > 150) {
      return {
        reply: `At AQI ${aqi} (${meta.label}) in ${city}, keep outdoor workouts brief and low-intensity, ideally in the 13:00–16:00 dip away from arterial roads. For ${PERSONA_LABELS[persona]}, prefer indoor movement or wear a fitted N95 outdoors.`,
        suggestedActions: [
          { label: 'Mask fit checklist', prompt: 'How do I check my N95 fit at home?' },
          { label: 'Plan my day', prompt: 'Generate a low-emission routine for my household.' },
        ],
      };
    }
    return {
      reply: `At AQI ${aqi} (${meta.label}) in ${city}, outdoor walks, cycling, and play are generally safe. Still prefer parks or side streets over busy junctions to avoid local tailpipe hotspots.`,
      suggestedActions: [
        {
          label: 'Calculate commute swap',
          prompt: 'What is the impact of switching my commute to metro?',
        },
      ],
    };
  }

  // 6. Mask & fit guidance
  if (/mask|n95|ffp2|respirator|fit/.test(lower)) {
    return {
      reply:
        'Use a NIOSH/IS-certified N95 or FFP2 (cloth and surgical masks leak PM2.5). Fit checklist: (1) pinch the nose bridge firmly, (2) place straps at crown + neck, (3) inhale sharply — the mask should pull slightly inward with zero air leak around the nose or cheeks. Use child-sized N95s for kids and replace after ~20 hours or when damp.',
      suggestedActions: [
        { label: 'Indoor air hacks', prompt: 'What can I do to keep indoor air clean today?' },
        { label: 'Plan my day', prompt: 'Generate a low-emission routine for my household.' },
      ],
    };
  }

  // 7. Schools & parent advisories
  if (/school|kids|child|recess|classroom|advisory|parent/.test(lower)) {
    return {
      reply: highSmog
        ? `School smog protocol at AQI ${aqi} (${city}): (1) move assembly, recess and PE indoors, (2) seal classrooms and run HEPA or DIY Corsi-Rosenthal purifiers (~₹3,500 each), (3) enforce engine-off zones at pickup gates, and (4) advise child-sized N95s for bus/walk commutes. Parent alert draft: "Due to ${meta.label} AQI (${aqi}), all outdoor activities are indoor today; please switch off vehicle engines at the gate."`
        : `At AQI ${aqi} (${meta.label}), outdoor school play is fine, but keep the school gate an engine-off zone so idling buses do not create a local PM2.5 hotspot.`,
      suggestedActions: [
        {
          label: 'Classroom purifier sizing',
          prompt: 'How do I size a purifier for a 40 m² classroom?',
        },
        { label: 'Plan my day', prompt: 'Generate a low-emission routine for my household.' },
      ],
    };
  }

  // 8. Routine / open-ended persona fallback
  const routineHint =
    aqi > 300
      ? 'stay indoors during the 06:00–10:00 and 18:00–23:00 inversion peaks, run filtration, wear an N95 outside, and shift one car trip to metro or cycle'
      : 'time outdoor errands for midday, keep cooking exhaust on, and switch short drives to cycle or transit';

  return {
    reply: `Current conditions in ${city}: AQI ${aqi} (${meta.label}), primary concern PM2.5. For your profile (${PERSONA_LABELS[persona]} — ${PERSONA_GOAL[persona]}), today's priority is: ${routineHint}. Ask me about masks, purifier sizing, schools, commutes or sustainable swaps for exact numbers.`,
    suggestedActions: [
      { label: 'Plan my day', prompt: 'Generate a low-emission routine for my household.' },
      { label: 'Indoor air hacks', prompt: 'What can I do to keep indoor air clean today?' },
      { label: 'Commute impact', prompt: 'What is the impact of switching my commute to metro?' },
    ],
  };
}
