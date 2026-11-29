import { describe, expect, it } from 'vitest';
import { staticDemoFetch } from './staticDemo';

describe('staticDemoFetch', () => {
  it('returns health, air quality snapshot and forecast', async () => {
    const health = await staticDemoFetch('/api/health');
    expect(health.status).toBe(200);
    const healthJson = (await health.json()) as { status: string };
    expect(healthJson.status).toBe('ok');

    const aqi = await staticDemoFetch('/api/air-quality/current?lat=28.6&lng=77.2&label=Noida');
    expect(aqi.status).toBe(200);
    const aqiJson = (await aqi.json()) as { location: { label: string }; aqi: number };
    expect(aqiJson.location.label).toBe('Noida');
    expect(aqiJson.aqi).toBeGreaterThan(400);

    const forecast = await staticDemoFetch('/api/air-quality/forecast?lat=28.6&lng=77.2');
    expect(forecast.status).toBe(200);
    const forecastJson = (await forecast.json()) as { points: unknown[] };
    expect(forecastJson.points).toHaveLength(24);
  });

  it('validates JSON and Zod contracts on POST endpoints', async () => {
    const badJson = await staticDemoFetch('/api/assistant/chat', {
      method: 'POST',
      body: '{bad-json',
    });
    expect(badJson.status).toBe(400);
    const badJsonBody = (await badJson.json()) as { error: { code: string } };
    expect(badJsonBody.error.code).toBe('INVALID_JSON');

    const chat = await staticDemoFetch('/api/assistant/chat', {
      method: 'POST',
      body: JSON.stringify({
        message: 'What is the impact if I cycle 4 km instead of driving?',
        persona: 'commuter',
        aqi: 220,
      }),
    });
    expect(chat.status).toBe(200);
    const chatBody = (await chat.json()) as { reply: string };
    expect(chatBody.reply).toContain('3.4 kg CO₂e');

    const missing = await staticDemoFetch('/api/does-not-exist');
    expect(missing.status).toBe(404);
  });
});
