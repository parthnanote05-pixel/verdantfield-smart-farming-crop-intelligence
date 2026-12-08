import type { AgronomicWeatherInsights, LocationOption, WeatherData } from '../../src/types';

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const FORECAST_TTL_MS = 10 * 60 * 1000;
const forecastCache = new Map<string, CacheEntry<WeatherData>>();

function computeAgronomicInsights(raw: Omit<WeatherData, 'agronomicInsights'>): AgronomicWeatherInsights {
  const dailyPrecip = raw.daily.precipitation_sum ?? [];
  const dailyEt0 = raw.daily.et0_fao_evapotranspiration ?? [];
  const totalPrecip7dMm = Number(dailyPrecip.reduce((acc, val) => acc + (val || 0), 0).toFixed(1));
  const totalEt07dMm = Number(dailyEt0.reduce((acc, val) => acc + (val || 0), 0).toFixed(1));
  const waterBalance7dMm = Number((totalPrecip7dMm - totalEt07dMm).toFixed(1));

  // Evaluate spraying window from current & next 6 hours
  const currentWind = raw.current.wind_speed_10m ?? 0;
  const currentGust = raw.current.wind_gusts_10m ?? 0;
  const currentHumidity = raw.current.relative_humidity_2m ?? 50;
  const nextRainProb = Math.max(...(raw.hourly.precipitation_probability?.slice(0, 6) ?? [0]));

  let sprayingStatus: 'Favorable' | 'Caution' | 'Hold' = 'Favorable';
  let sprayingReason = 'Calm wind speeds, low drift potential, and dry window over next 6 hours.';

  if (nextRainProb >= 55 || (raw.current.precipitation ?? 0) > 0.2) {
    sprayingStatus = 'Hold';
    sprayingReason = `Wash-off risk: ${Math.round(nextRainProb)}% precipitation chance within 6 hours.`;
  } else if (currentWind > 18 || currentGust > 28) {
    sprayingStatus = 'Hold';
    sprayingReason = `High spray drift risk: wind ${Math.round(currentWind)} km/h (gusts ${Math.round(currentGust)} km/h).`;
  } else if (currentWind > 12 || currentHumidity < 35 || currentHumidity > 88) {
    sprayingStatus = 'Caution';
    sprayingReason =
      currentWind > 12
        ? `Moderate breeze (${Math.round(currentWind)} km/h); use low-drift nozzles.`
        : `Humidity at ${Math.round(currentHumidity)}% may affect foliar absorption.`;
  }

  const min7d = Math.min(...(raw.daily.temperature_2m_min ?? [15]));
  const max7d = Math.max(...(raw.daily.temperature_2m_max ?? [25]));

  const frostAdvisory =
    min7d <= 2.5
      ? `Low temperatures dipping to ${min7d.toFixed(1)}°C in the 7-day window. Protect sensitive blossoms and delay pre-dawn overhead watering.`
      : null;

  const heatAdvisory =
    max7d >= 33
      ? `Peak temperatures reaching ${max7d.toFixed(1)}°C. Shift drip irrigation to 04:00–06:30 to minimize evaporative loss.`
      : null;

  const dailyWorkability = (raw.daily.time ?? []).map((date, i) => {
    const windMax = raw.daily.wind_speed_10m_max?.[i] ?? 0;
    const rainProb = raw.daily.precipitation_probability_max?.[i] ?? 0;
    const rainSum = raw.daily.precipitation_sum?.[i] ?? 0;
    const tMax = raw.daily.temperature_2m_max?.[i] ?? 20;
    const tMin = raw.daily.temperature_2m_min?.[i] ?? 10;

    if (rainProb >= 60 || rainSum >= 5 || windMax >= 26) {
      return {
        date,
        sprayWindow: 'Hold' as const,
        advisory: rainSum >= 5 ? 'Rain runoff / wash-off risk' : 'High wind drift risk',
      };
    }
    if (windMax >= 16 || rainProb >= 35) {
      return {
        date,
        sprayWindow: 'Caution' as const,
        advisory: 'Early morning calm window only',
      };
    }
    if (tMin <= 2) {
      return {
        date,
        sprayWindow: 'Caution' as const,
        advisory: 'Frost watch before sunrise',
      };
    }
    if (tMax >= 33) {
      return {
        date,
        sprayWindow: 'Caution' as const,
        advisory: 'Avoid midday foliar sprays',
      };
    }
    return {
      date,
      sprayWindow: 'Favorable' as const,
      advisory: 'Clear field & spray conditions',
    };
  });

  return {
    waterBalance7dMm,
    totalPrecip7dMm,
    totalEt07dMm,
    sprayingStatus,
    sprayingReason,
    frostAdvisory,
    heatAdvisory,
    dailyWorkability,
  };
}

export async function searchLocations(query: string): Promise<LocationOption[]> {
  const clean = query.trim();
  if (clean.length < 2 || clean.length > 100) {
    return [];
  }
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', clean);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const response = await fetch(url.toString(), {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error('Upstream location directory returned an error.');
  }
  const data = await response.json();
  if (!Array.isArray(data.results)) {
    return [];
  }
  return data.results.map((item: Record<string, unknown>) => ({
    id: Number(item.id),
    name: String(item.name ?? ''),
    admin1: item.admin1 ? String(item.admin1) : '',
    country: item.country ? String(item.country) : '',
    latitude: Number(item.latitude),
    longitude: Number(item.longitude),
    timezone: String(item.timezone ?? 'auto'),
  }));
}

export async function getForecast(lat: number, lon: number): Promise<WeatherData> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = forecastCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', lat.toString());
  url.searchParams.set('longitude', lon.toString());
  url.searchParams.set(
    'current',
    [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'wind_gusts_10m',
      'dew_point_2m',
      'shortwave_radiation',
    ].join(',')
  );
  url.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'relative_humidity_2m',
      'precipitation_probability',
      'precipitation',
      'et0_fao_evapotranspiration',
      'soil_moisture_0_to_1cm',
      'soil_temperature_0cm',
      'wind_speed_10m',
    ].join(',')
  );
  url.searchParams.set(
    'daily',
    [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'precipitation_probability_max',
      'et0_fao_evapotranspiration',
      'wind_speed_10m_max',
      'uv_index_max',
      'sunrise',
      'sunset',
    ].join(',')
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const response = await fetch(url.toString(), {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error('Upstream weather forecast service returned an error.');
  }

  const raw = (await response.json()) as Omit<WeatherData, 'agronomicInsights'>;
  const enriched: WeatherData = {
    ...raw,
    agronomicInsights: computeAgronomicInsights(raw),
  };

  forecastCache.set(key, {
    expiresAt: Date.now() + FORECAST_TTL_MS,
    data: enriched,
  });

  return enriched;
}
