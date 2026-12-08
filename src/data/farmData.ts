import type { CropSamplePreset, CropScanRecord, IrrigationZone, LocationOption } from '../types';

export const HERO_FARM_IMAGE = '/src/assets/images/hero_precision_farm_1796396459301.jpg';
export const FIELD_STATION_IMAGE = '/src/assets/images/field_sensor_station_1796396462425.jpg';

export const PRESET_LOCATIONS: LocationOption[] = [
  {
    id: 5350937,
    name: 'Fresno',
    admin1: 'California',
    country: 'United States',
    latitude: 36.7477,
    longitude: -119.7724,
    timezone: 'America/Los_Angeles',
  },
  {
    id: 4846834,
    name: 'Ames',
    admin1: 'Iowa',
    country: 'United States',
    latitude: 42.0347,
    longitude: -93.6199,
    timezone: 'America/Chicago',
  },
  {
    id: 1261731,
    name: 'Nashik',
    admin1: 'Maharashtra',
    country: 'India',
    latitude: 19.9975,
    longitude: 73.7898,
    timezone: 'Asia/Kolkata',
  },
  {
    id: 2745088,
    name: 'Wageningen',
    admin1: 'Gelderland',
    country: 'Netherlands',
    latitude: 51.9692,
    longitude: 5.6654,
    timezone: 'Europe/Amsterdam',
  },
];

export const CROP_SAMPLE_PRESETS: CropSamplePreset[] = [
  {
    id: 'sample-blight',
    label: 'Roma Tomato Leaf',
    cropType: 'Roma Tomato (Solanum lycopersicum)',
    plotName: 'Block A · North Drip',
    symptoms: 'Concentric dark brown rings on lower mature leaflets with slight yellow halo along leaf margins after humid mornings.',
    imageUrl: '/src/assets/images/crop_sample_blight_1796396459297.jpg',
  },
  {
    id: 'sample-nitrogen',
    label: 'Sweet Corn V5',
    cropType: 'Sweet Corn (Zea mays)',
    plotName: 'Block B · East Pivot',
    symptoms: 'Lower older leaves showing pale yellowish-green V-shaped chlorosis along midrib and leaf tips.',
    imageUrl: '/src/assets/images/crop_sample_nitrogen_1796396462319.jpg',
  },
  {
    id: 'sample-healthy',
    label: 'Wheat & Soy Canopy',
    cropType: 'Winter Wheat & Soybean Rotation',
    plotName: 'Block C · South Terrace',
    symptoms: 'Routine canopy inspection following morning dew. Foliage appears turgid with uniform green pigmentation.',
    imageUrl: '/src/assets/images/crop_sample_healthy_1796396461408.jpg',
  },
];

export const INITIAL_IRRIGATION_ZONES: IrrigationZone[] = [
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
];

export const INITIAL_SCAN_HISTORY: CropScanRecord[] = [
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
];

export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1 || code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Morning Fog';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 67) return 'Rain Showers';
  if (code >= 71 && code <= 77) return 'Snow / Frost';
  if (code >= 80 && code <= 82) return 'Rain Squalls';
  if (code >= 95) return 'Thunderstorm Risk';
  return 'Variable Conditions';
}
