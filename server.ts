import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  applyZoneRecommendations,
  createIrrigationZone,
  deleteCropScan,
  deleteIrrigationZone,
  getFarmState,
  saveCropScan,
  setActiveLocation,
  setRainSkipThreshold,
  toggleZoneValve,
  updateIrrigationZone,
} from './server/store';
import { getForecast, searchLocations } from './server/services/weatherService';
import {
  runCropAnalysis,
  runFieldAssistant,
  runIrrigationOptimization,
} from './server/services/geminiService';
import type { IrrigationZone, LocationOption, ZoneRecommendation } from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function formatAiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  if (
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('not configured')
  ) {
    return {
      status: 400,
      message: 'AI service key is missing or invalid. Please check your key in the Settings > Secrets panel.',
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return {
      status: 429,
      message: 'AI request quota reached. Please retry shortly or verify billing settings in Settings > Secrets.',
    };
  }
  return { status: 500, message };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Authoritative persistent farm state
  app.get('/api/farm/state', (_req, res) => {
    res.json(getFarmState());
  });

  app.put('/api/farm/location', (req, res) => {
    const body = req.body as Partial<LocationOption>;
    if (
      !body ||
      typeof body.name !== 'string' ||
      typeof body.latitude !== 'number' ||
      typeof body.longitude !== 'number' ||
      body.latitude < -90 ||
      body.latitude > 90 ||
      body.longitude < -180 ||
      body.longitude > 180
    ) {
      return res.status(400).json({ error: 'Valid location name and coordinates are required.' });
    }
    const saved = setActiveLocation({
      id: typeof body.id === 'number' ? body.id : Date.now(),
      name: body.name.slice(0, 80),
      admin1: typeof body.admin1 === 'string' ? body.admin1.slice(0, 80) : '',
      country: typeof body.country === 'string' ? body.country.slice(0, 80) : '',
      latitude: body.latitude,
      longitude: body.longitude,
      timezone: typeof body.timezone === 'string' ? body.timezone.slice(0, 60) : 'auto',
    });
    return res.json({ activeLocation: saved });
  });

  // Weather Search & Forecast (Open-Meteo + server-side agronomic engine)
  app.get('/api/weather/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const results = await searchLocations(q);
      return res.json({ results });
    } catch (err) {
      console.error('Weather search error:', err);
      return res.status(502).json({ error: 'Unable to reach weather location directory.' });
    }
  });

  app.get('/api/weather/forecast', async (req, res) => {
    try {
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      }
      const data = await getForecast(lat, lon);
      return res.json(data);
    } catch (err) {
      console.error('Weather forecast error:', err);
      return res.status(502).json({ error: 'Failed to load localized weather forecast.' });
    }
  });

  // Real-Time Crop Analysis (Gemini 4 Hydrogen + persisted scan history)
  app.post('/api/crop/analyze', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType,
        previewUrl,
        cropType,
        plotName,
        symptoms,
        locationName,
        weatherContext,
      } = req.body ?? {};

      if (!cropType && !imageBase64 && !symptoms) {
        return res.status(400).json({ error: 'Please provide a crop photo, crop type, or observed symptoms.' });
      }

      if (typeof imageBase64 === 'string' && imageBase64.length > 10 * 1024 * 1024) {
        return res.status(413).json({ error: 'Uploaded image exceeds 10 MB limit.' });
      }

      const safeCropType = typeof cropType === 'string' ? cropType.slice(0, 120) : 'Unspecified Crop';
      const safePlotName = typeof plotName === 'string' ? plotName.slice(0, 120) : 'General Block';
      const safeSymptoms = typeof symptoms === 'string' ? symptoms.slice(0, 1200) : '';
      const safeLocation = typeof locationName === 'string' ? locationName.slice(0, 120) : '';
      const safeWeather = typeof weatherContext === 'string' ? weatherContext.slice(0, 300) : '';

      const result = await runCropAnalysis({
        imageBase64: typeof imageBase64 === 'string' ? imageBase64 : undefined,
        mimeType: typeof mimeType === 'string' ? mimeType : undefined,
        cropType: safeCropType,
        plotName: safePlotName,
        symptoms: safeSymptoms,
        locationName: safeLocation,
        weatherContext: safeWeather,
      });

      const storedImageUrl =
        typeof previewUrl === 'string' && previewUrl.startsWith('/src/assets/images/')
          ? previewUrl
          : typeof imageBase64 === 'string' && imageBase64.startsWith('data:image/')
          ? imageBase64
          : '';

      const savedRecord = saveCropScan({
        cropType: safeCropType,
        plotName: safePlotName,
        imageUrl: storedImageUrl,
        result,
      });

      return res.json({ result, record: savedRecord });
    } catch (err) {
      console.error('Crop analysis error:', err);
      const { status, message } = formatAiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.delete('/api/crop/scans/:id', (req, res) => {
    const ok = deleteCropScan(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Scan record not found.' });
    return res.json({ deleted: true });
  });

  // Automated Irrigation CRUD & AI Scheduling
  app.post('/api/irrigation/zones', (req, res) => {
    const body = req.body ?? {};
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || typeof body.crop !== 'string' || body.crop.trim().length < 2) {
      return res.status(400).json({ error: 'Zone name and crop variety are required.' });
    }
    const allowedMethods: IrrigationZone['method'][] = ['Drip Line', 'Center Pivot', 'Micro-Sprinkler', 'Subsurface'];
    const method = allowedMethods.includes(body.method) ? body.method : 'Drip Line';
    const zone = createIrrigationZone({
      name: body.name.trim().slice(0, 80),
      crop: body.crop.trim().slice(0, 80),
      areaHa: Math.max(0.5, Math.min(500, Number(body.areaHa) || 10)),
      method,
      targetMoisturePct: Math.max(20, Math.min(65, Number(body.targetMoisturePct) || 40)),
      durationMin: Math.max(5, Math.min(180, Number(body.durationMin) || 35)),
      nextRunTime: typeof body.nextRunTime === 'string' && /^\d{2}:\d{2}$/.test(body.nextRunTime) ? body.nextRunTime : '05:30',
      flowRateLpm: Math.max(20, Math.min(2000, Number(body.flowRateLpm) || 240)),
      growthStage: typeof body.growthStage === 'string' && body.growthStage.trim() ? body.growthStage.trim().slice(0, 60) : 'Vegetative',
    });
    return res.status(201).json({ zone, state: getFarmState() });
  });

  app.patch('/api/irrigation/zones/:id', (req, res) => {
    const body = req.body ?? {};
    const updated = updateIrrigationZone(req.params.id, {
      targetMoisturePct: typeof body.targetMoisturePct === 'number' ? body.targetMoisturePct : undefined,
      durationMin: typeof body.durationMin === 'number' ? body.durationMin : undefined,
      mode: body.mode,
      nextRunTime: typeof body.nextRunTime === 'string' ? body.nextRunTime : undefined,
    });
    if (!updated) return res.status(404).json({ error: 'Irrigation zone not found.' });
    return res.json({ zone: updated, state: getFarmState() });
  });

  app.post('/api/irrigation/zones/:id/toggle', (req, res) => {
    const updated = toggleZoneValve(req.params.id);
    if (!updated) return res.status(404).json({ error: 'Irrigation zone not found.' });
    return res.json({ zone: updated, state: getFarmState() });
  });

  app.delete('/api/irrigation/zones/:id', (req, res) => {
    const ok = deleteIrrigationZone(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Irrigation zone not found.' });
    return res.json({ deleted: true, state: getFarmState() });
  });

  app.put('/api/irrigation/policy', (req, res) => {
    const threshold = Number(req.body?.rainSkipThreshold);
    if (!Number.isFinite(threshold)) {
      return res.status(400).json({ error: 'Valid rainSkipThreshold number is required.' });
    }
    const saved = setRainSkipThreshold(threshold);
    return res.json({ rainSkipThreshold: saved, state: getFarmState() });
  });

  app.post('/api/irrigation/optimize', async (req, res) => {
    try {
      const state = getFarmState();
      if (state.zones.length === 0) {
        return res.status(400).json({ error: 'No irrigation zones configured.' });
      }
      let weather = null;
      try {
        weather = await getForecast(state.activeLocation.latitude, state.activeLocation.longitude);
      } catch {
        weather = null;
      }

      const optimization = await runIrrigationOptimization({
        zones: state.zones,
        rainSkipThreshold: state.rainSkipThreshold,
        weather,
        locationName: `${state.activeLocation.name}, ${state.activeLocation.country}`,
      });

      return res.json(optimization);
    } catch (err) {
      console.error('Irrigation optimization error:', err);
      const { status, message } = formatAiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/irrigation/apply', (req, res) => {
    const { zoneRecommendations, estimatedWaterSavingsPct } = req.body ?? {};
    if (!Array.isArray(zoneRecommendations) || zoneRecommendations.length === 0) {
      return res.status(400).json({ error: 'Recommendations array is required.' });
    }
    applyZoneRecommendations(
      zoneRecommendations as ZoneRecommendation[],
      Number(estimatedWaterSavingsPct) || 0
    );
    return res.json({ state: getFarmState() });
  });

  // Farmer Assistance Field Advisor (Grounded in live server state + weather)
  app.post('/api/assistant/ask', async (req, res) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!question || question.length > 800) {
        return res.status(400).json({ error: 'Please enter a concise farming question.' });
      }

      const state = getFarmState();
      let weatherSummary = '';
      try {
        const w = await getForecast(state.activeLocation.latitude, state.activeLocation.longitude);
        weatherSummary = `${w.current.temperature_2m}°C, Humidity ${w.current.relative_humidity_2m}%, Wind ${w.current.wind_speed_10m} km/h, 7d Precip ${w.agronomicInsights.totalPrecip7dMm}mm, 7d ET0 ${w.agronomicInsights.totalEt07dMm}mm, Spray Window: ${w.agronomicInsights.sprayingStatus}`;
      } catch {
        weatherSummary = '';
      }

      const activeZonesSummary = state.zones
        .map((z) => `${z.name} (${z.crop}): soil ${z.soilMoisturePct}% vs target ${z.targetMoisturePct}%, mode ${z.mode}`)
        .join('; ');

      const latestScan = state.cropScans[0]
        ? `${state.cropScans[0].cropType} in ${state.cropScans[0].plotName}: ${state.cropScans[0].result.healthStatus} - ${state.cropScans[0].result.diagnosisTitle}`
        : undefined;

      const answer = await runFieldAssistant({
        question,
        locationName: `${state.activeLocation.name}, ${state.activeLocation.admin1 || state.activeLocation.country}`,
        weatherSummary,
        activeZonesSummary,
        recentDiagnosis: latestScan,
      });

      return res.json({ answer });
    } catch (err) {
      console.error('Assistant ask error:', err);
      const { status, message } = formatAiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // Serve Vite middlewares in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VerdantField server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
