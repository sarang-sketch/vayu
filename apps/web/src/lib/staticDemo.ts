/**
 * Static-demo API — a complete browser-side implementation of the VayuSense
 * backend used for self-contained static deployments.
 *
 * Delegates all domain math, Zod validation, and context-aware reasoning to
 * `@vayusense/shared` so there is zero duplication with the Cloud Functions API.
 */
import {
  buildContextualChatReply,
  buildContextualRoutine,
  chatRequestSchema,
  communityReportSchema,
  computeSwapImpact,
  DEMO_LOCATION,
  DEMO_REPORTS,
  demoForecast,
  demoSnapshot,
  lexiconSentiment,
  routineRequestSchema,
  SWAPS,
  swapImpactRequestSchema,
  translateDemoAdvisory,
  type CommunityReport,
} from '@vayusense/shared';

const reports: CommunityReport[] = [...DEMO_REPORTS];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorJson(code: string, message: string, status = 400): Response {
  return json({ error: { code, message, requestId: 'demo' } }, status);
}

/** Simulated latency that respects AbortSignal cancellation. */
function settle(ms = 260, signal?: AbortSignal | null): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseJsonBody(raw: BodyInit | null | undefined): unknown {
  if (typeof raw !== 'string' || raw.trim().length === 0) return {};
  return JSON.parse(raw) as unknown;
}

export async function staticDemoFetch(path: string, init?: RequestInit): Promise<Response> {
  const url = new URL(path, 'https://demo.vayusense.app');
  const method = (init?.method ?? 'GET').toUpperCase();
  const route = url.pathname.replace(/\/$/, '');
  const signal = init?.signal;

  let body: unknown = {};
  if (method !== 'GET' && init?.body !== undefined) {
    try {
      body = parseJsonBody(init.body);
    } catch {
      return errorJson('INVALID_JSON', 'Request body must be valid JSON.', 400);
    }
  }

  if (route === '/api/health') {
    await settle(120, signal);
    return json({
      status: 'ok',
      service: 'vayusense-api',
      version: '1.0.0 · static demo',
      uptimeSeconds: 0,
      services: {
        gemini: 'demo',
        airQuality: 'demo',
        sentiment: 'lexicon',
        translation: 'dictionary',
        recaptcha: 'demo',
        firestore: 'demo',
      },
    });
  }

  if (route === '/api/air-quality/current') {
    await settle(280, signal);
    const label = url.searchParams.get('label') ?? DEMO_LOCATION.label;
    return json(demoSnapshot(label));
  }

  if (route === '/api/air-quality/forecast') {
    await settle(300, signal);
    return json({ points: demoForecast() });
  }

  if (route === '/api/assistant/chat' && method === 'POST') {
    await settle(450, signal);
    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorJson(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid chat payload',
      );
    }
    const { message, persona, aqi, city } = parsed.data;
    return json({
      ...buildContextualChatReply(message, persona, aqi, city),
      meta: { model: 'gemini-2.5-flash', demo: true },
    });
  }

  if (route === '/api/routine/generate' && method === 'POST') {
    await settle(520, signal);
    const parsed = routineRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorJson(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid routine payload',
      );
    }
    return json({
      ...buildContextualRoutine(parsed.data),
      meta: { model: 'gemini-2.5-flash', demo: true },
    });
  }

  if (route === '/api/community/reports' && method === 'GET') {
    await settle(220, signal);
    return json({ reports });
  }

  if (route === '/api/community/reports' && method === 'POST') {
    await settle(380, signal);
    const parsed = communityReportSchema.safeParse(body);
    if (!parsed.success) {
      return errorJson(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid report payload',
      );
    }
    const input = parsed.data;
    const report: CommunityReport = {
      id: `demo-${Date.now()}`,
      location: input.location,
      category: input.category,
      description: input.description,
      severity: input.severity as CommunityReport['severity'],
      sentimentScore: lexiconSentiment(input.description),
      authorName: 'You (demo)',
      createdAt: new Date().toISOString(),
    };
    reports.unshift(report);
    return json(
      { report, sentimentSource: 'lexicon', recaptcha: { score: 0.9, source: 'demo' } },
      201,
    );
  }

  if (route === '/api/swaps' && method === 'GET') {
    await settle(140, signal);
    return json({ swaps: SWAPS });
  }

  if (route === '/api/swaps/impact' && method === 'POST') {
    await settle(180, signal);
    const parsed = swapImpactRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorJson(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid swap payload',
      );
    }
    try {
      return json(
        computeSwapImpact(parsed.data.swapId, parsed.data.quantityPerDay, parsed.data.daysPerWeek),
      );
    } catch (error) {
      return errorJson(
        'VALIDATION_ERROR',
        error instanceof Error ? error.message : 'Invalid swap',
        400,
      );
    }
  }

  if (route === '/api/translate' && method === 'POST') {
    await settle(160, signal);
    const rec = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    const text = String(rec.text ?? '');
    const target = String(rec.target ?? 'en');
    return json(translateDemoAdvisory(text, target));
  }

  return errorJson('NOT_FOUND', 'Route not found', 404);
}
