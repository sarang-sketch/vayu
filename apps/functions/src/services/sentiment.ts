/**
 * Sentiment analysis for community reports.
 * Production: Google Cloud Natural Language API (documentSentiment.score).
 * Demo/fallback: a deterministic lexicon scorer so moderation triage still
 * works offline. Scores are in [-1, 1].
 */
import { lexiconSentiment } from '@vayusense/shared';
import { z } from 'zod';
import { config } from '../config';
import { logInfo, logWarn } from '../lib/logger';

export { lexiconSentiment };

const nlResponseSchema = z.object({
  documentSentiment: z.object({ score: z.number(), magnitude: z.number().optional() }).optional(),
});

export interface SentimentResult {
  score: number;
  source: 'google_natural_language' | 'lexicon';
}

export async function analyzeSentiment(text: string): Promise<SentimentResult> {
  if (config.demo.sentiment) {
    return { score: lexiconSentiment(text), source: 'lexicon' };
  }
  try {
    const response = await fetch(
      `https://language.googleapis.com/v1/documents:analyzeSentiment?key=${config.nlApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document: { type: 'PLAIN_TEXT', content: text },
          encodingType: 'UTF8',
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = nlResponseSchema.parse(await response.json());
    const score = data.documentSentiment?.score ?? lexiconSentiment(text);
    logInfo('community.report_created', { sentimentSource: 'google_natural_language', score });
    return { score, source: 'google_natural_language' };
  } catch (error) {
    logWarn('service.demo_fallback', { service: 'natural_language', reason: String(error) });
    return { score: lexiconSentiment(text), source: 'lexicon' };
  }
}
