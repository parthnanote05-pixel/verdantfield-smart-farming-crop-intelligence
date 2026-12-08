import { useState } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import {
  FIELD_STATION_IMAGE,
  PRESET_LOCATIONS,
  describeWeatherCode,
} from '../data/farmData';
import type { LocationOption, WeatherData } from '../types';
import { ResilientImage } from './ResilientImage';

interface WeatherViewProps {
  location: LocationOption;
  weather: WeatherData | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onSelectLocation: (loc: LocationOption) => Promise<void>;
}

export function WeatherView({
  location,
  weather,
  weatherLoading,
  weatherError,
  onSelectLocation,
}: WeatherViewProps) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<LocationOption[]>([]);
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/weather/search?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      setSearchResults(Array.isArray(data.results) ? data.results : []);
    } finally {
      setSearching(false);
    }
  }

  function handleUseMyLocation() {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable in this environment.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await onSelectLocation({
          id: Date.now(),
          name: 'Local Station',
          admin1: `${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
          country: 'GPS Coordinates',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          timezone: 'auto',
        });
        setSearchResults([]);
      },
      () => {
        setGeoError('Location permission denied. Search for your town or region above.');
      },
      { timeout: 6000 }
    );
  }

  // Build 24-hour SVG chart data
  const hours = weather?.hourly.time.slice(0, 24) ?? [];
  const temps = weather?.hourly.temperature_2m.slice(0, 24) ?? [];
  const rainProbs = weather?.hourly.precipitation_probability.slice(0, 24) ?? [];
  const et0Hourly = weather?.hourly.et0_fao_evapotranspiration.slice(0, 24) ?? [];

  const minTemp = temps.length ? Math.min(...temps) - 2 : 0;
  const maxTemp = temps.length ? Math.max(...temps) + 2 : 35;
  const tempRange = Math.max(1, maxTemp - minTemp);

  const svgWidth = 760;
  const svgHeight = 220;
  const padX = 28;
  const padY = 24;
  const plotW = svgWidth - padX * 2;
  const plotH = svgHeight - padY * 2;

  const tempPoints = temps
    .map((t, i) => {
      const x = padX + (i / Math.max(1, temps.length - 1)) * plotW;
      const y = padY + ((maxTemp - t) / tempRange) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const soilMoisturePct =
    weather?.hourly.soil_moisture_0_to_1cm?.[0] !== undefined
      ? (weather.hourly.soil_moisture_0_to_1cm[0] * 100).toFixed(1)
      : '—';

  const soilTemp =
    weather?.hourly.soil_temperature_0cm?.[0] !== undefined
      ? weather.hourly.soil_temperature_0cm[0].toFixed(1)
      : '—';

  return (
    <div className="space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DCE2D9] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#132018]">
            Localized Weather & Microclimate Insights
          </h1>
          <p className="mt-1 text-sm text-[#4D5E53]">
            Live surface conditions, soil temperature, evapotranspiration, and 7-day spray
            workability for {location.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRESET_LOCATIONS.map((preset) => {
            const active = preset.name === location.name;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectLocation(preset)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#EFF2EC] text-[#132018] hover:bg-[#DCE5D8]'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#DCE2D9] hover:border-[#15803D] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Use My Location</span>
          </button>
        </div>
      </div>

      {/* Location Search Bar */}
      <div className="bg-white border border-[#DCE2D9] rounded-xl p-4">
        <form onSubmit={handleSearch} className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6C7C71] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any agricultural region, town, or city (e.g., Salinas, Pune, Des Moines)..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {searching ? 'Searching...' : 'Find Location'}
          </button>
        </form>

        {geoError && <p className="mt-2 text-xs text-[#B45309]">{geoError}</p>}

        {searchResults.length > 0 && (
          <div className="mt-3 pt-3 border-t border-[#EAEFEA] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {searchResults.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={async () => {
                  await onSelectLocation(item);
                  setSearchResults([]);
                  setQuery('');
                }}
                className="text-left px-3 py-2 rounded-lg bg-[#F7F8F5] hover:bg-[#EAEFEA] border border-[#E2E7E0] text-xs cursor-pointer"
              >
                <div className="font-semibold text-[#132018]">{item.name}</div>
                <div className="text-[#6C7C71]">
                  {[item.admin1, item.country].filter(Boolean).join(', ')}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {weatherError && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]">
          {weatherError}
        </div>
      )}

      {/* Current Station Conditions & Advisories */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-8 bg-white border border-[#DCE2D9] rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-[#EAEFEA]">
            <div>
              <div className="text-xs font-medium text-[#6C7C71]">
                {location.name}
                {location.admin1 ? `, ${location.admin1}` : ''} · {location.country}
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-4xl font-mono font-bold tabular-nums text-[#132018]">
                  {weatherLoading || !weather
                    ? '—'
                    : `${weather.current.temperature_2m.toFixed(1)}°C`}
                </span>
                <span className="text-sm font-medium text-[#4D5E53]">
                  {weather ? describeWeatherCode(weather.current.weather_code) : 'Loading'}
                </span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-xs text-[#6C7C71]">Spraying Suitability</div>
              <div
                className={`mt-1 text-sm font-semibold ${
                  weather?.agronomicInsights.sprayingStatus === 'Favorable'
                    ? 'text-[#15803D]'
                    : weather?.agronomicInsights.sprayingStatus === 'Caution'
                    ? 'text-[#B45309]'
                    : 'text-[#B91C1C]'
                }`}
              >
                {weather?.agronomicInsights.sprayingStatus === 'Favorable'
                  ? '● Favorable'
                  : weather?.agronomicInsights.sprayingStatus === 'Caution'
                  ? '▲ Caution'
                  : '■ Hold'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
            <div>
              <div className="text-xs text-[#6C7C71]">Relative Humidity</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#132018]">
                {weather ? `${weather.current.relative_humidity_2m}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6C7C71]">Wind & Gusts</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#132018]">
                {weather
                  ? `${Math.round(weather.current.wind_speed_10m)} / ${Math.round(
                      weather.current.wind_gusts_10m
                    )} km/h`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6C7C71]">Solar Radiation</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#132018]">
                {weather ? `${Math.round(weather.current.shortwave_radiation)} W/m²` : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6C7C71]">Topsoil Moisture (0–1cm)</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#132018]">
                {soilMoisturePct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6C7C71]">Soil Surface Temp</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#132018]">
                {soilTemp}°C
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6C7C71]">Dew Point</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#132018]">
                {weather ? `${weather.current.dew_point_2m.toFixed(1)}°C` : '—'}
              </div>
            </div>
          </div>

          {weather && (
            <div className="pt-4 border-t border-[#EAEFEA] space-y-2 text-xs text-[#2C3B32]">
              <div>
                <span className="font-semibold text-[#132018]">Spray Window Note: </span>
                {weather.agronomicInsights.sprayingReason}
              </div>
              {weather.agronomicInsights.frostAdvisory && (
                <div className="text-[#B45309] font-medium">
                  Frost Advisory: {weather.agronomicInsights.frostAdvisory}
                </div>
              )}
              {weather.agronomicInsights.heatAdvisory && (
                <div className="text-[#B45309] font-medium">
                  Heat Stress Advisory: {weather.agronomicInsights.heatAdvisory}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 relative rounded-xl overflow-hidden border border-[#DCE2D9] min-h-[240px]">
          <ResilientImage
            src={FIELD_STATION_IMAGE}
            alt="Field microclimate weather and soil moisture station"
            className="w-full h-full lg:h-full object-cover"
            fallbackLabel="Field Sensor Station"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex flex-col justify-end p-5">
            <div className="text-xs text-white/80 font-mono tabular-nums">
              {weather?.daily.sunrise?.[0]?.split('T')[1] ?? '06:30'} Sunrise ·{' '}
              {weather?.daily.sunset?.[0]?.split('T')[1] ?? '17:15'} Sunset
            </div>
            <div className="text-sm font-medium text-white mt-1">
              Open-Meteo Agronomic Telemetry
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 24-Hour Temperature & Precipitation SVG Chart */}
      {hours.length > 0 && (
        <section className="bg-white border border-[#DCE2D9] rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#132018]">
                24-Hour Temperature, Rain Probability & ET₀
              </h2>
              <p className="text-xs text-[#6C7C71]">
                Move cursor across hours to inspect exact hourly temperature, rain probability, and
                evapotranspiration
              </p>
            </div>
            {hoveredHourIdx !== null && (
              <div className="text-xs font-mono tabular-nums text-[#132018] bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg px-3 py-1.5">
                {hours[hoveredHourIdx].split('T')[1]} · {temps[hoveredHourIdx].toFixed(1)}°C · Rain{' '}
                {rainProbs[hoveredHourIdx]}% · ET₀ {et0Hourly[hoveredHourIdx].toFixed(2)} mm
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full min-w-[540px] h-56 select-none"
              onMouseLeave={() => setHoveredHourIdx(null)}
            >
              {/* Horizontal baseline grids */}
              {[0.25, 0.5, 0.75].map((frac) => {
                const y = padY + frac * plotH;
                return (
                  <line
                    key={frac}
                    x1={padX}
                    x2={svgWidth - padX}
                    y1={y}
                    y2={y}
                    stroke="#EAEFEA"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Precipitation probability bars */}
              {rainProbs.map((prob, i) => {
                const x = padX + (i / Math.max(1, rainProbs.length - 1)) * plotW;
                const barH = (prob / 100) * (plotH * 0.65);
                return (
                  <rect
                    key={i}
                    x={x - 5}
                    y={padY + plotH - barH}
                    width={10}
                    height={barH}
                    rx={2}
                    fill="#93C5FD"
                    opacity={0.45}
                  />
                );
              })}

              {/* Temperature polyline */}
              <polyline
                fill="none"
                stroke="#15803D"
                strokeWidth="2.5"
                strokeLinejoin="round"
                points={tempPoints}
              />

              {/* Hover crosshair and data points */}
              {temps.map((t, i) => {
                const x = padX + (i / Math.max(1, temps.length - 1)) * plotW;
                const y = padY + ((maxTemp - t) / tempRange) * plotH;
                const isHovered = hoveredHourIdx === i;
                return (
                  <g key={i}>
                    {isHovered && (
                      <line
                        x1={x}
                        x2={x}
                        y1={padY}
                        y2={padY + plotH}
                        stroke="#132018"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isHovered ? 5 : 2.5}
                      fill={isHovered ? '#132018' : '#15803D'}
                    />
                    <rect
                      x={x - plotW / 48}
                      y={0}
                      width={plotW / 24}
                      height={svgHeight}
                      fill="transparent"
                      onMouseEnter={() => setHoveredHourIdx(i)}
                    />
                    {i % 4 === 0 && (
                      <text
                        x={x}
                        y={svgHeight - 4}
                        textAnchor="middle"
                        className="fill-[#6C7C71] text-[10px] font-mono"
                      >
                        {hours[i].split('T')[1]}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      )}

      {/* 7-Day Agronomic Outlook Table */}
      {weather && (
        <section className="bg-white border border-[#DCE2D9] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EAEFEA]">
            <h2 className="font-display text-lg font-semibold text-[#132018]">
              7-Day Field Workability & Evapotranspiration Outlook
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAEFEA] text-xs font-medium text-[#6C7C71] bg-[#FAFBF9]">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Conditions</th>
                  <th className="py-3 px-4 text-right">Min / Max</th>
                  <th className="py-3 px-4 text-right">Rain (Prob)</th>
                  <th className="py-3 px-4 text-right">ET₀</th>
                  <th className="py-3 px-4 text-right">Max Wind</th>
                  <th className="py-3 px-6">Spray Window</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFEA] text-sm">
                {weather.daily.time.map((date, idx) => {
                  const work = weather.agronomicInsights.dailyWorkability[idx];
                  return (
                    <tr key={date} className="hover:bg-[#F7F8F5] transition-colors">
                      <td className="py-3.5 px-6 font-mono text-xs tabular-nums text-[#132018]">
                        {date}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#4D5E53]">
                        {describeWeatherCode(weather.daily.weather_code[idx])}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#132018]">
                        {weather.daily.temperature_2m_min[idx].toFixed(1)}° /{' '}
                        {weather.daily.temperature_2m_max[idx].toFixed(1)}°C
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#132018]">
                        {weather.daily.precipitation_sum[idx].toFixed(1)} mm (
                        {weather.daily.precipitation_probability_max[idx]}%)
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#132018]">
                        {weather.daily.et0_fao_evapotranspiration[idx].toFixed(1)} mm
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#6C7C71]">
                        {Math.round(weather.daily.wind_speed_10m_max[idx])} km/h
                      </td>
                      <td className="py-3.5 px-6 text-xs">
                        <span
                          className={`font-semibold ${
                            work?.sprayWindow === 'Favorable'
                              ? 'text-[#15803D]'
                              : work?.sprayWindow === 'Caution'
                              ? 'text-[#B45309]'
                              : 'text-[#B91C1C]'
                          }`}
                        >
                          {work?.sprayWindow === 'Favorable'
                            ? '● Favorable'
                            : work?.sprayWindow === 'Caution'
                            ? '▲ Caution'
                            : '■ Hold'}
                        </span>
                        <span className="text-[#6C7C71] ml-2">· {work?.advisory}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
