export type NavSection = 'overview' | 'crop-analysis' | 'irrigation' | 'weather';

export interface LocationOption {
  id: number;
  name: string;
  admin1: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface WeatherCurrent {
  time: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  precipitation: number;
  weather_code: number;
  wind_speed_10m: number;
  wind_gusts_10m: number;
  dew_point_2m: number;
  shortwave_radiation: number;
}

export interface WeatherHourly {
  time: string[];
  temperature_2m: number[];
  relative_humidity_2m: number[];
  precipitation_probability: number[];
  precipitation: number[];
  et0_fao_evapotranspiration: number[];
  soil_moisture_0_to_1cm: number[];
  soil_temperature_0cm: number[];
  wind_speed_10m: number[];
}

export interface WeatherDaily {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  precipitation_probability_max: number[];
  et0_fao_evapotranspiration: number[];
  wind_speed_10m_max: number[];
  uv_index_max: number[];
  sunrise: string[];
  sunset: string[];
}

export interface AgronomicWeatherInsights {
  waterBalance7dMm: number;
  totalPrecip7dMm: number;
  totalEt07dMm: number;
  sprayingStatus: 'Favorable' | 'Caution' | 'Hold';
  sprayingReason: string;
  frostAdvisory: string | null;
  heatAdvisory: string | null;
  dailyWorkability: Array<{
    date: string;
    sprayWindow: 'Favorable' | 'Caution' | 'Hold';
    advisory: string;
  }>;
}

export interface WeatherData {
  latitude: number;
  longitude: number;
  timezone: string;
  current: WeatherCurrent;
  hourly: WeatherHourly;
  daily: WeatherDaily;
  agronomicInsights: AgronomicWeatherInsights;
}

export interface CropSamplePreset {
  id: string;
  label: string;
  cropType: string;
  plotName: string;
  symptoms: string;
  imageUrl: string;
}

export type CropHealthStatus = 'Healthy' | 'Watch' | 'Action Required';

export interface CropAnalysisResult {
  healthStatus: CropHealthStatus;
  diagnosisTitle: string;
  summary: string;
  visualIndicators: string[];
  likelyCauses: string[];
  immediateActions: string[];
  irrigationAdvice: string;
  preventiveCare: string;
}

export interface CropScanRecord {
  id: string;
  timestamp: string;
  cropType: string;
  plotName: string;
  imageUrl: string;
  result: CropAnalysisResult;
}

export type IrrigationMode = 'Auto' | 'Scheduled' | 'Irrigating' | 'Paused';

export interface IrrigationZone {
  id: string;
  name: string;
  crop: string;
  areaHa: number;
  method: 'Drip Line' | 'Center Pivot' | 'Micro-Sprinkler' | 'Subsurface';
  soilMoisturePct: number;
  targetMoisturePct: number;
  mode: IrrigationMode;
  nextRunTime: string;
  durationMin: number;
  flowRateLpm: number;
  growthStage: string;
}

export interface IrrigationLogEntry {
  id: string;
  timestamp: string;
  zoneName: string;
  action: string;
  detail: string;
}

export interface ZoneRecommendation {
  zoneId: string;
  zoneName: string;
  recommendedAction: 'Irrigate' | 'Defer' | 'Reduce' | 'Maintain';
  recommendedDurationMin: number;
  suggestedStartTime: string;
  targetMoisturePct: number;
  rationale: string;
}

export interface IrrigationOptimizationResult {
  overallStrategy: string;
  estimatedWaterSavingsPct: number;
  zoneRecommendations: ZoneRecommendation[];
}

export interface FarmStatePayload {
  activeLocation: LocationOption;
  rainSkipThreshold: number;
  zones: IrrigationZone[];
  irrigationLogs: IrrigationLogEntry[];
  cropScans: CropScanRecord[];
}
