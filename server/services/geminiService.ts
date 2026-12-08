import { GoogleGenAI, Type } from '@google/genai';
import type {
  CropAnalysisResult,
  IrrigationOptimizationResult,
  IrrigationZone,
  WeatherData,
} from '../../src/types';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : '';
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export async function runCropAnalysis(input: {
  imageBase64?: string;
  mimeType?: string;
  cropType: string;
  plotName: string;
  symptoms: string;
  locationName: string;
  weatherContext: string;
}): Promise<CropAnalysisResult> {
  const ai = getClient();
  const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];

  if (input.imageBase64 && input.imageBase64.length > 0) {
    const cleanBase64 = input.imageBase64.includes(',')
      ? input.imageBase64.split(',')[1]
      : input.imageBase64;
    const allowedMime =
      input.mimeType && /^image\/(jpeg|jpg|png|webp)$/i.test(input.mimeType)
        ? input.mimeType
        : 'image/jpeg';
    parts.push({
      inlineData: {
        mimeType: allowedMime,
        data: cleanBase64,
      },
    });
  }

  parts.push({
    text: [
      `Analyze this crop sample and field report for a commercial grower.`,
      `Crop / Cultivar: ${input.cropType || 'Unspecified crop'}`,
      `Field / Plot: ${input.plotName || 'General field block'}`,
      `Location: ${input.locationName || 'Field station'}`,
      input.weatherContext ? `Current Local Weather: ${input.weatherContext}` : '',
      input.symptoms
        ? `Farmer Observations: ${input.symptoms}`
        : 'Farmer Observations: Evaluate foliage color, lesions, moisture stress, or pest damage from the image.',
      `Provide a grounded, actionable agronomic diagnosis. Avoid vague hype or arbitrary numeric innovation scores.`,
    ]
      .filter(Boolean)
      .join('\n'),
  });

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction:
          'You are a senior field agronomist and plant pathologist. Inspect crop photos and field notes carefully, identify diseases, nutrient deficiencies, water stress, or healthy vigor accurately, and prescribe practical, safe field actions.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            healthStatus: {
              type: Type.STRING,
              enum: ['Healthy', 'Watch', 'Action Required'],
              description: 'Overall crop health classification.',
            },
            diagnosisTitle: {
              type: Type.STRING,
              description: 'Concise name of the condition or healthy state.',
            },
            summary: {
              type: Type.STRING,
              description:
                'Two to three sentence plain-language assessment referencing observed foliage or environmental clues.',
            },
            visualIndicators: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Specific visual cues or symptoms identified in the image or field notes.',
            },
            likelyCauses: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Primary fungal, bacterial, nutrient, pest, or microclimate drivers.',
            },
            immediateActions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Concrete, prioritized steps the farmer should take over the next 24 to 72 hours.',
            },
            irrigationAdvice: {
              type: Type.STRING,
              description:
                'Specific watering timing or volume adjustment considering local weather and leaf wetness.',
            },
            preventiveCare: {
              type: Type.STRING,
              description: 'Follow-up monitoring interval and preventive management guidance.',
            },
          },
          required: [
            'healthStatus',
            'diagnosisTitle',
            'summary',
            'visualIndicators',
            'likelyCauses',
            'immediateActions',
            'irrigationAdvice',
            'preventiveCare',
          ],
        },
      },
    })
  );

  return JSON.parse((response.text ?? '{}').trim()) as CropAnalysisResult;
}

export async function runIrrigationOptimization(input: {
  zones: IrrigationZone[];
  rainSkipThreshold: number;
  weather: WeatherData | null;
  locationName: string;
}): Promise<IrrigationOptimizationResult> {
  const ai = getClient();

  const weatherSummary = input.weather
    ? `Temp ${input.weather.current.temperature_2m}°C, Humidity ${input.weather.current.relative_humidity_2m}%, Wind ${input.weather.current.wind_speed_10m} km/h, 7-day precip ${input.weather.agronomicInsights.totalPrecip7dMm} mm, 7-day ET0 ${input.weather.agronomicInsights.totalEt07dMm} mm`
    : 'Weather telemetry unavailable; rely on conservative soil moisture balance.';

  const forecastDays = input.weather
    ? input.weather.daily.time.slice(0, 4).map((date, idx) => ({
        date,
        maxTempC: input.weather!.daily.temperature_2m_max[idx],
        rainMm: input.weather!.daily.precipitation_sum[idx],
        rainProbPct: input.weather!.daily.precipitation_probability_max[idx],
        et0Mm: input.weather!.daily.et0_fao_evapotranspiration[idx],
      }))
    : [];

  const prompt = [
    `Optimize the automated irrigation schedule for ${input.locationName} using live evapotranspiration (ET0) and precipitation data.`,
    `Rain-Skip Policy Threshold: Defer irrigation if 24h precipitation probability exceeds ${input.rainSkipThreshold}%.`,
    `Current Weather: ${weatherSummary}`,
    `4-Day Forecast: ${JSON.stringify(forecastDays)}`,
    `Active Zones: ${JSON.stringify(input.zones)}`,
    `Return recommendations for every zoneId provided.`,
  ].join('\n\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a precision irrigation engineer. Balance crop root-zone moisture targets against FAO-56 reference evapotranspiration (ET0) and upcoming rainfall to prevent overwatering and conserve water.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallStrategy: {
              type: Type.STRING,
              description: 'Concise 2-sentence summary of the irrigation strategy given local ET0 and rainfall forecast.',
            },
            estimatedWaterSavingsPct: {
              type: Type.NUMBER,
              description: 'Realistic percentage of water saved compared to a fixed daily schedule (0 to 60).',
            },
            zoneRecommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  zoneId: { type: Type.STRING },
                  zoneName: { type: Type.STRING },
                  recommendedAction: {
                    type: Type.STRING,
                    enum: ['Irrigate', 'Defer', 'Reduce', 'Maintain'],
                  },
                  recommendedDurationMin: { type: Type.NUMBER },
                  suggestedStartTime: { type: Type.STRING },
                  targetMoisturePct: { type: Type.NUMBER },
                  rationale: { type: Type.STRING },
                },
                required: [
                  'zoneId',
                  'zoneName',
                  'recommendedAction',
                  'recommendedDurationMin',
                  'suggestedStartTime',
                  'targetMoisturePct',
                  'rationale',
                ],
              },
            },
          },
          required: ['overallStrategy', 'estimatedWaterSavingsPct', 'zoneRecommendations'],
        },
      },
    })
  );

  return JSON.parse((response.text ?? '{}').trim()) as IrrigationOptimizationResult;
}

export async function runFieldAssistant(input: {
  question: string;
  locationName: string;
  weatherSummary: string;
  activeZonesSummary: string;
  recentDiagnosis?: string;
}): Promise<string> {
  const ai = getClient();

  const prompt = [
    `Farmer Question: ${input.question.trim()}`,
    `Farm Location: ${input.locationName}`,
    input.weatherSummary ? `Live Local Weather: ${input.weatherSummary}` : '',
    input.activeZonesSummary ? `Irrigation Zones State: ${input.activeZonesSummary}` : '',
    input.recentDiagnosis ? `Recent Crop Scan: ${input.recentDiagnosis}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are VerdantField Agronomic Advisor, assisting farmers with practical, concise, field-ready guidance on crop protection, soil nutrition, irrigation timing, and weather risk mitigation. Keep responses under 180 words, clear and readable in plain prose without markdown headings or code syntax.',
      },
    })
  );

  return (response.text ?? '').trim();
}
