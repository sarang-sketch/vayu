/**
 * Google Cloud Translation for multilingual health advisories.
 * Demo mode ships pre-translated Hindi advisories; unsupported targets pass
 * through unchanged so the UI never breaks.
 */
import { translateDemoAdvisory } from '@vayusense/shared';
import { z } from 'zod';
import { config } from '../config';
import { logWarn } from '../lib/logger';

const translateResponseSchema = z.object({
  data: z.object({ translations: z.array(z.object({ translatedText: z.string() })) }).optional(),
});

export interface TranslationResult {
  translatedText: string;
  source: 'google_cloud_translation' | 'demo_dictionary' | 'passthrough';
}

export async function translateText(text: string, target: string): Promise<TranslationResult> {
  if (target === 'en') return { translatedText: text, source: 'passthrough' };

  if (config.demo.translate) {
    return translateDemoAdvisory(text, target);
  }

  try {
    const response = await fetch(
      `https://translation.googleapis.com/language/translate/v2?key=${config.translateApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: text, target, format: 'text' }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = translateResponseSchema.parse(await response.json());
    const translated = data.data?.translations[0]?.translatedText;
    return translated
      ? { translatedText: translated, source: 'google_cloud_translation' }
      : { translatedText: text, source: 'passthrough' };
  } catch (error) {
    logWarn('service.demo_fallback', { service: 'cloud_translation', reason: String(error) });
    return { translatedText: text, source: 'passthrough' };
  }
}
