import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  CropAnalysisResult,
  CropScanRecord,
  FarmStatePayload,
  IrrigationLogEntry,
  IrrigationMode,
  IrrigationZone,
  LocationOption,
  ZoneRecommendation,
} from '../src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'farm-db.json');

const SEED_STATE: FarmStatePayload = {
  activeLocation: {
    id: 5350937,
    name: 'Fresno',
    admin1: 'California',
    country: 'United States',
    latitude: 36.7477,
    longitude: -119.7724,
    timezone: 'America/Los_Angeles',
  },
  rainSkipThreshold: 55,
  zones: [
    {
      id: 'zone-a',
      name: 'Block A · North Drip',
      crop: 'Roma Tomatoes',
      areaHa: 14.5,
      method: 'Drip Line',
      soilMoisturePct: 31,
      targetMoisturePct: 42,
      mode: 'Auto',
      nextRunTime: '05:30',
      durationMin: 45,
      flowRateLpm: 240,
      growthStage: 'Flowering & Fruit Set',
    },
    {
      id: 'zone-b',
      name: 'Block B · East Pivot',
      crop: 'Sweet Corn (V5)',
      areaHa: 28.0,
      method: 'Center Pivot',
      soilMoisturePct: 38,
      targetMoisturePct: 40,
      mode: 'Scheduled',
      nextRunTime: '06:15',
      durationMin: 35,
      flowRateLpm: 520,
      growthStage: 'Vegetative V5',
    },
    {
      id: 'zone-c',
      name: 'Block C · South Terrace',
      crop: 'Winter Wheat',
      areaHa: 22.0,
      method: 'Subsurface',
      soilMoisturePct: 46,
      targetMoisturePct: 44,
      mode: 'Paused',
      nextRunTime: '18:45',
      durationMin: 20,
      flowRateLpm: 310,
      growthStage: 'Grain Fill',
    },
    {
      id: 'zone-d',
      name: 'Block D · Orchard Ridge',
      crop: 'Honeycrisp Apples',
      areaHa: 11.2,
      method: 'Micro-Sprinkler',
      soilMoisturePct: 27,
      targetMoisturePct: 38,
      mode: 'Auto',
      nextRunTime: '04:45',
      durationMin: 50,
      flowRateLpm: 195,
      growthStage: 'Fruitlet Expansion',
    },
  ],
  irrigationLogs: [
    {
      id: 'log-seed-1',
      timestamp: 'Today · 05:30',
      zoneName: 'Block A · North Drip',
      action: 'Scheduled Cycle Completed',
      detail: 'Delivered 10,800 L over 45 min · root-zone moisture +6%',
    },
    {
      id: 'log-seed-2',
      timestamp: 'Today · 06:00',
      zoneName: 'Block C · South Terrace',
      action: 'Auto-Paused',
      detail: 'Soil moisture at 46% exceeded 44% target threshold',
    },
  ],
  cropScans: [
    {
      id: 'scan-initial-1',
      timestamp: 'Today · 06:40',
      cropType: 'Winter Wheat & Soybean Rotation',
      plotName: 'Block C · South Terrace',
      imageUrl: '/src/assets/images/crop_sample_healthy_1796396461408.jpg',
      result: {
        healthStatus: 'Healthy',
        diagnosisTitle: 'Nominal Vegetative Vigor',
        summary:
          'Canopy leaves exhibit strong chlorophyll uniformity and healthy turgor with morning dew retention and no visible necrotic lesions.',
        visualIndicators: [
          'Uniform deep-green leaf blade coloration',
          'Intact leaf margins without tip burn or curling',
        ],
        likelyCauses: ['Balanced root-zone moisture and sufficient nitrogen uptake'],
        immediateActions: [
          'Maintain current subsurface irrigation schedule at 44% moisture target',
          'Continue weekly scouting along south field borders',
        ],
        irrigationAdvice: 'No supplemental watering needed today; soil moisture is above target.',
        preventiveCare: 'Re-inspect canopy 7 days post-heading to monitor for rust pustules.',
      },
    },
  ],
};

function formatTimeLabel(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `Today · ${hh}:${mm}`;
}

function ensureStore(): FarmStatePayload {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = structuredClone(SEED_STATE);
    writeStoreAtomic(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<FarmStatePayload>;
    return {
      activeLocation: parsed.activeLocation ?? structuredClone(SEED_STATE.activeLocation),
      rainSkipThreshold:
        typeof parsed.rainSkipThreshold === 'number'
          ? parsed.rainSkipThreshold
          : SEED_STATE.rainSkipThreshold,
      zones: Array.isArray(parsed.zones) ? parsed.zones : structuredClone(SEED_STATE.zones),
      irrigationLogs: Array.isArray(parsed.irrigationLogs)
        ? parsed.irrigationLogs
        : structuredClone(SEED_STATE.irrigationLogs),
      cropScans: Array.isArray(parsed.cropScans)
        ? parsed.cropScans
        : structuredClone(SEED_STATE.cropScans),
    };
  } catch {
    const fallback = structuredClone(SEED_STATE);
    writeStoreAtomic(fallback);
    return fallback;
  }
}

function writeStoreAtomic(state: FarmStatePayload): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

let stateCache: FarmStatePayload = ensureStore();

export function getFarmState(): FarmStatePayload {
  return structuredClone(stateCache);
}

export function setActiveLocation(location: LocationOption): LocationOption {
  stateCache = {
    ...stateCache,
    activeLocation: location,
  };
  writeStoreAtomic(stateCache);
  return stateCache.activeLocation;
}

export function setRainSkipThreshold(threshold: number): number {
  const clamped = Math.max(20, Math.min(90, Math.round(threshold)));
  stateCache = {
    ...stateCache,
    rainSkipThreshold: clamped,
    irrigationLogs: [
      {
        id: `log-${Date.now()}`,
        timestamp: formatTimeLabel(),
        zoneName: 'All Zones',
        action: 'Rain-Skip Policy Updated',
        detail: `Automated deferral threshold set to ${clamped}% precipitation probability`,
      },
      ...stateCache.irrigationLogs,
    ].slice(0, 30),
  };
  writeStoreAtomic(stateCache);
  return stateCache.rainSkipThreshold;
}

export function createIrrigationZone(input: {
  name: string;
  crop: string;
  areaHa: number;
  method: IrrigationZone['method'];
  targetMoisturePct: number;
  durationMin: number;
  nextRunTime: string;
  flowRateLpm: number;
  growthStage: string;
}): IrrigationZone {
  const zone: IrrigationZone = {
    id: `zone-${Date.now().toString(36)}`,
    name: input.name,
    crop: input.crop,
    areaHa: input.areaHa,
    method: input.method,
    soilMoisturePct: Math.max(20, Math.min(55, input.targetMoisturePct - 6)),
    targetMoisturePct: input.targetMoisturePct,
    mode: 'Scheduled',
    nextRunTime: input.nextRunTime,
    durationMin: input.durationMin,
    flowRateLpm: input.flowRateLpm,
    growthStage: input.growthStage,
  };
  stateCache = {
    ...stateCache,
    zones: [...stateCache.zones, zone],
    irrigationLogs: [
      {
        id: `log-${Date.now()}`,
        timestamp: formatTimeLabel(),
        zoneName: zone.name,
        action: 'Zone Added',
        detail: `${zone.crop} (${zone.areaHa} ha) · ${zone.method} · Target ${zone.targetMoisturePct}%`,
      },
      ...stateCache.irrigationLogs,
    ].slice(0, 30),
  };
  writeStoreAtomic(stateCache);
  return zone;
}

export function updateIrrigationZone(
  id: string,
  patch: Partial<Pick<IrrigationZone, 'targetMoisturePct' | 'durationMin' | 'mode' | 'nextRunTime' | 'soilMoisturePct'>>
): IrrigationZone | null {
  const index = stateCache.zones.findIndex((z) => z.id === id);
  if (index === -1) return null;

  const current = stateCache.zones[index];
  const updated: IrrigationZone = {
    ...current,
    ...(typeof patch.targetMoisturePct === 'number'
      ? { targetMoisturePct: Math.max(20, Math.min(65, Math.round(patch.targetMoisturePct))) }
      : {}),
    ...(typeof patch.durationMin === 'number'
      ? { durationMin: Math.max(0, Math.min(180, Math.round(patch.durationMin))) }
      : {}),
    ...(typeof patch.soilMoisturePct === 'number'
      ? { soilMoisturePct: Math.max(10, Math.min(75, Math.round(patch.soilMoisturePct))) }
      : {}),
    ...(patch.mode ? { mode: patch.mode } : {}),
    ...(patch.nextRunTime ? { nextRunTime: patch.nextRunTime } : {}),
  };

  const nextZones = [...stateCache.zones];
  nextZones[index] = updated;
  stateCache = {
    ...stateCache,
    zones: nextZones,
  };
  writeStoreAtomic(stateCache);
  return updated;
}

export function deleteIrrigationZone(id: string): boolean {
  const existing = stateCache.zones.find((z) => z.id === id);
  if (!existing) return false;
  stateCache = {
    ...stateCache,
    zones: stateCache.zones.filter((z) => z.id !== id),
    irrigationLogs: [
      {
        id: `log-${Date.now()}`,
        timestamp: formatTimeLabel(),
        zoneName: existing.name,
        action: 'Zone Removed',
        detail: `${existing.crop} block archived from automated rotation`,
      },
      ...stateCache.irrigationLogs,
    ].slice(0, 30),
  };
  writeStoreAtomic(stateCache);
  return true;
}

export function toggleZoneValve(id: string): IrrigationZone | null {
  const current = stateCache.zones.find((z) => z.id === id);
  if (!current) return null;

  const isCurrentlyIrrigating = current.mode === 'Irrigating';
  const nextMode: IrrigationMode = isCurrentlyIrrigating ? 'Auto' : 'Irrigating';
  const updated = updateIrrigationZone(id, {
    mode: nextMode,
    soilMoisturePct: isCurrentlyIrrigating
      ? Math.min(60, current.soilMoisturePct + 3)
      : current.soilMoisturePct,
  });

  if (updated) {
    stateCache = {
      ...stateCache,
      irrigationLogs: [
        {
          id: `log-${Date.now()}`,
          timestamp: formatTimeLabel(),
          zoneName: updated.name,
          action: isCurrentlyIrrigating ? 'Manual Valve Closed' : 'Manual Valve Opened',
          detail: isCurrentlyIrrigating
            ? `Cycle stopped manually · soil moisture ${updated.soilMoisturePct}%`
            : `Delivering ${updated.flowRateLpm} L/min · ${updated.method}`,
        },
        ...stateCache.irrigationLogs,
      ].slice(0, 30),
    };
    writeStoreAtomic(stateCache);
  }
  return updated;
}

export function applyZoneRecommendations(
  recommendations: ZoneRecommendation[],
  estimatedWaterSavingsPct: number
): IrrigationZone[] {
  const recMap = new Map(recommendations.map((r) => [r.zoneId, r]));
  const updatedZones = stateCache.zones.map((zone) => {
    const rec = recMap.get(zone.id);
    if (!rec) return zone;
    let nextMode: IrrigationMode = zone.mode;
    if (rec.recommendedAction === 'Defer') {
      nextMode = 'Paused';
    } else if (rec.recommendedAction === 'Irrigate') {
      nextMode = 'Auto';
    } else {
      nextMode = 'Scheduled';
    }
    return {
      ...zone,
      durationMin: Math.max(0, Math.min(180, Math.round(rec.recommendedDurationMin))),
      nextRunTime: rec.suggestedStartTime,
      targetMoisturePct: Math.max(20, Math.min(65, Math.round(rec.targetMoisturePct))),
      mode: nextMode,
    };
  });

  stateCache = {
    ...stateCache,
    zones: updatedZones,
    irrigationLogs: [
      {
        id: `log-${Date.now()}`,
        timestamp: formatTimeLabel(),
        zoneName: `${recommendations.length} Zones`,
        action: 'AI Schedule Applied',
        detail: `ET₀ & forecast optimization applied · est. ${Math.round(estimatedWaterSavingsPct)}% water savings`,
      },
      ...stateCache.irrigationLogs,
    ].slice(0, 30),
  };
  writeStoreAtomic(stateCache);
  return updatedZones;
}

export function saveCropScan(input: {
  cropType: string;
  plotName: string;
  imageUrl: string;
  result: CropAnalysisResult;
}): CropScanRecord {
  const record: CropScanRecord = {
    id: `scan-${Date.now().toString(36)}`,
    timestamp: formatTimeLabel(),
    cropType: input.cropType,
    plotName: input.plotName,
    imageUrl: input.imageUrl,
    result: input.result,
  };
  stateCache = {
    ...stateCache,
    cropScans: [record, ...stateCache.cropScans].slice(0, 20),
  };
  writeStoreAtomic(stateCache);
  return record;
}

export function deleteCropScan(id: string): boolean {
  const exists = stateCache.cropScans.some((s) => s.id === id);
  if (!exists) return false;
  stateCache = {
    ...stateCache,
    cropScans: stateCache.cropScans.filter((s) => s.id !== id),
  };
  writeStoreAtomic(stateCache);
  return true;
}
