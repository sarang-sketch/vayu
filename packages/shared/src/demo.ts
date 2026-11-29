/**
 * Shared deterministic winter-smog scenario, lexicon sentiment and Hindi
 * advisory dictionary. Consumed by both the Cloud Functions backend and the
 * browser-side static demo so there is one source of truth and zero drift.
 * @module @vayusense/shared/demo
 */
import { categoryOf, computeAqi } from './aqi';
import type { AirQualitySnapshot, CommunityReport, ForecastPoint, PollutantReading } from './types';

export interface WardCell {
  name: string;
  lat: number;
  lng: number;
  aqi: number;
}

export const DEMO_LOCATION = { lat: 28.6139, lng: 77.209, label: 'New Delhi' };

const DEMO_CONCENTRATIONS = { pm25: 285, pm10: 420, no2: 96, o3: 42, so2: 28, co: 3.4, nh3: 210 };

const UNIT_BY_POLLUTANT: Record<string, 'µg/m³' | 'mg/m³'> = { co: 'mg/m³' };

export function demoReadings(): PollutantReading[] {
  return Object.entries(DEMO_CONCENTRATIONS).map(([pollutant, concentration]) => ({
    pollutant: pollutant as PollutantReading['pollutant'],
    concentration,
    unit: UNIT_BY_POLLUTANT[pollutant] ?? 'µg/m³',
  }));
}

export function demoSnapshot(label = DEMO_LOCATION.label): AirQualitySnapshot {
  const result = computeAqi(DEMO_CONCENTRATIONS);
  return {
    location: { ...DEMO_LOCATION, label },
    aqi: result.aqi,
    category: categoryOf(result.aqi),
    dominant: result.dominant,
    pollutants: demoReadings(),
    observedAt: '2026-11-23T08:00:00+05:30',
    source: 'demo',
  };
}

/** 24-hour forecast with the classic double-peak winter inversion pattern. */
export function demoForecast(): ForecastPoint[] {
  const points: ForecastPoint[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const morningPeak = Math.exp(-((hour - 8) ** 2) / 8);
    const eveningPeak = Math.exp(-((hour - 22) ** 2) / 10);
    const aqi = Math.round(330 + 95 * morningPeak + 110 * eveningPeak);
    points.push({
      hour: `${String(hour).padStart(2, '0')}:00`,
      aqi,
      pm25: Math.round(aqi * 0.62),
    });
  }
  return points;
}

/** Ward-level cells used by the map overlay and demo heatmap. */
export const DEMO_WARDS: WardCell[] = [
  { name: 'Anand Vihar', lat: 28.6469, lng: 77.316, aqi: 462 },
  { name: 'Punjabi Bagh', lat: 28.6683, lng: 77.1254, aqi: 441 },
  { name: 'RK Puram', lat: 28.5635, lng: 77.1762, aqi: 418 },
  { name: 'Mandir Marg', lat: 28.6364, lng: 77.1987, aqi: 405 },
  { name: 'Dwarka Sec-8', lat: 28.5708, lng: 77.0712, aqi: 392 },
  { name: 'Rohini', lat: 28.7325, lng: 77.1199, aqi: 430 },
  { name: 'Jahangirpuri', lat: 28.7259, lng: 77.1623, aqi: 455 },
  { name: 'Okhla Phase-2', lat: 28.5308, lng: 77.2713, aqi: 409 },
  { name: 'Narela', lat: 28.8228, lng: 77.1019, aqi: 388 },
  { name: 'Najafgarh', lat: 28.6092, lng: 76.9798, aqi: 356 },
  { name: 'Sonia Vihar', lat: 28.7105, lng: 77.2495, aqi: 421 },
  { name: 'ITO', lat: 28.6289, lng: 77.2405, aqi: 437 },
];

export const DEMO_REPORTS: CommunityReport[] = [
  {
    id: 'demo-1',
    location: { lat: 28.6469, lng: 77.316, label: 'Anand Vihar' },
    category: 'burning',
    description:
      'Garbage and leaf burning near the school gate since 6 AM. Thick smoke entering classrooms.',
    severity: 5,
    sentimentScore: -0.8,
    authorName: 'Meera S.',
    createdAt: '2026-11-23T06:40:00+05:30',
  },
  {
    id: 'demo-2',
    location: { lat: 28.6289, lng: 77.2405, label: 'ITO Crossing' },
    category: 'traffic',
    description:
      'Long idling queues at the signal; buses and trucks standing with engines on for 10+ minutes.',
    severity: 4,
    sentimentScore: -0.6,
    authorName: 'Arjun K.',
    createdAt: '2026-11-23T08:15:00+05:30',
  },
  {
    id: 'demo-3',
    location: { lat: 28.5635, lng: 77.1762, label: 'RK Puram' },
    category: 'construction',
    description:
      'Demolition work without dust screens or water sprinkling. Dust visible across the block.',
    severity: 3,
    sentimentScore: -0.4,
    authorName: 'Farhan A.',
    createdAt: '2026-11-22T17:20:00+05:30',
  },
  {
    id: 'demo-4',
    location: { lat: 28.7325, lng: 77.1199, label: 'Rohini' },
    category: 'other',
    description:
      'Residents started a weekend car-free street play hour. Kids played outside with masks, great initiative!',
    severity: 1,
    sentimentScore: 0.7,
    authorName: 'Divya R.',
    createdAt: '2026-11-22T10:05:00+05:30',
  },
];

const NEGATIVE_WORDS = [
  'smoke',
  'burning',
  'terrible',
  'choking',
  'awful',
  'dangerous',
  'angry',
  'worst',
  'sick',
  'polluted',
  'hazard',
  'suffocating',
  'bad',
  'severe',
  'toxic',
  'illegal',
  'dust',
  'idling',
];

const POSITIVE_WORDS = [
  'great',
  'good',
  'clean',
  'happy',
  'thanks',
  'initiative',
  'better',
  'improved',
  'love',
  'excellent',
  'hope',
  'proud',
  'community',
  'success',
];

/** Deterministic lexicon sentiment in [-1, 1]. */
export function lexiconSentiment(text: string): number {
  const words = text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  const neg = words.filter((w) => NEGATIVE_WORDS.includes(w)).length;
  const pos = words.filter((w) => POSITIVE_WORDS.includes(w)).length;
  const score = (pos - neg) / (pos + neg + 2);
  return Math.round(score * 100) / 100;
}

export const HI_ADVISORIES: Record<string, string> = {
  'Health emergency: serious risk for everyone. Avoid all outdoor exposure, seal windows, run purifiers, follow official advisories.':
    'स्वास्थ्य आपातकाल: सभी के लिए गंभीर जोखिम। बाहर जाने से बचें, खिड़कियां बंद रखें, एयर प्यूरीफायर चलाएं और आधिकारिक सलाह का पालन करें।',
  'Respiratory illness on prolonged exposure. Keep kids and elders indoors, run purification, N95 mandatory outside.':
    'लंबे समय तक संपर्क से श्वसन रोग का खतरा। बच्चों और बुजुर्गों को घर के अंदर रखें, प्यूरीफायर चलाएं, बाहर N95 अनिवार्य।',
  'Breathing discomfort for most people on prolonged exposure. Prefer indoor activities; use N95 outdoors.':
    'अधिकांश लोगों को सांस लेने में तकलीफ हो सकती है। घर के अंदर गतिविधियां करें; बाहर N95 पहनें।',
  'Breathing discomfort for people with lung/heart conditions. Limit prolonged outdoor exertion for kids and elders.':
    'फेफड़ों या हृदय रोग से पीड़ित लोगों को सांस लेने में असुविधा हो सकती है। बच्चों और बुजुर्गों के लिए बाहर अधिक परिश्रम सीमित करें।',
  'Minor breathing discomfort for sensitive people. Most activities are fine.':
    'संवेदनशील लोगों को हल्की सांस की असुविधा हो सकती है। अधिकांश गतिविधियां सामान्य रूप से की जा सकती हैं।',
  'Air is clean. Open windows, enjoy outdoor play and ventilate freely.':
    'हवा साफ है। खिड़कियां खोलें, बाहर खेलने का आनंद लें और खुलकर हवा आने दें।',
};

/** Offline dictionary translation for known CPCB health advisories. */
export function translateDemoAdvisory(
  text: string,
  target: string,
): { translatedText: string; source: 'demo_dictionary' | 'passthrough' } {
  if (target === 'hi' && HI_ADVISORIES[text]) {
    return { translatedText: HI_ADVISORIES[text], source: 'demo_dictionary' };
  }
  return { translatedText: text, source: 'passthrough' };
}
