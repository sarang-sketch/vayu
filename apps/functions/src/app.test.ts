import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app';

let server: Server;
let baseUrl = '';

beforeAll(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('Express API integration', () => {
  it('serves GET /api/health with security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const body = (await res.json()) as { status: string; services: Record<string, string> };
    expect(body.status).toBe('ok');
    expect(body.services.gemini).toBe('demo');
  });

  it('computes CPCB AQI and rejects invalid coordinates', async () => {
    const okRes = await fetch(`${baseUrl}/api/air-quality/current?lat=28.61&lng=77.21&label=Delhi`);
    expect(okRes.status).toBe(200);
    const snap = (await okRes.json()) as { aqi: number; category: string };
    expect(snap.aqi).toBeGreaterThan(400);
    expect(snap.category).toBe('severe');

    const badRes = await fetch(`${baseUrl}/api/air-quality/current?lat=999&lng=77.21`);
    expect(badRes.status).toBe(400);
    const err = (await badRes.json()) as { error: { code: string } };
    expect(err.error.code).toBe('VALIDATION_ERROR');
  });

  it('serves 24-hour forecast', async () => {
    const res = await fetch(`${baseUrl}/api/air-quality/forecast?lat=28.61&lng=77.21`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { points: unknown[] };
    expect(body.points).toHaveLength(24);
  });

  it('generates contextual assistant replies and daily routines', async () => {
    const chatRes = await fetch(`${baseUrl}/api/assistant/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'How do I size a purifier for a 20 m² bedroom?',
        persona: 'asthma',
        aqi: 415,
        city: 'New Delhi',
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatBody = (await chatRes.json()) as { reply: string; meta: { demo: boolean } };
    expect(chatBody.reply).toContain('240 m³/h');
    expect(chatBody.meta.demo).toBe(true);

    const routineRes = await fetch(`${baseUrl}/api/routine/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persona: 'school_admin',
        city: 'New Delhi',
        aqi: 415,
        householdSize: 4,
        commuteKm: 10,
        sensitivities: ['Asthma'],
      }),
    });
    expect(routineRes.status).toBe(200);
    const routineBody = (await routineRes.json()) as { title: string; steps: unknown[] };
    expect(routineBody.title).toContain('School');
    expect(routineBody.steps.length).toBeGreaterThanOrEqual(4);
  });

  it('calculates swap impact and rejects invalid swap input', async () => {
    const ok = await fetch(`${baseUrl}/api/swaps/impact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ swapId: 'car-to-metro', quantityPerDay: 12, daysPerWeek: 5 }),
    });
    expect(ok.status).toBe(200);
    const data = (await ok.json()) as { weeklyCo2eKg: number };
    expect(data.weeklyCo2eKg).toBeCloseTo(8.4, 2);

    const bad = await fetch(`${baseUrl}/api/swaps/impact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ swapId: 'car-to-metro', quantityPerDay: -1, daysPerWeek: 5 }),
    });
    expect(bad.status).toBe(400);
  });

  it('triages community reports and returns structured 404 on unknown routes', async () => {
    const postRes = await fetch(`${baseUrl}/api/community/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        location: { lat: 28.61, lng: 77.2, label: 'Test Ward' },
        category: 'burning',
        description: 'Terrible toxic smoke near the school gate.',
        severity: 5,
      }),
    });
    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as { report: { sentimentScore: number } };
    expect(created.report.sentimentScore).toBeLessThan(0);

    const notFound = await fetch(`${baseUrl}/api/unknown-route`);
    expect(notFound.status).toBe(404);
    const nfBody = (await notFound.json()) as { error: { code: string; requestId: string } };
    expect(nfBody.error.code).toBe('NOT_FOUND');
    expect(nfBody.error.requestId).toBeTruthy();
  });
});
