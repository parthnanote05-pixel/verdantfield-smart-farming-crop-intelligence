import { useState } from 'react';
import { ArrowRight, Droplets, Loader2, Send, Sprout } from 'lucide-react';
import { HERO_FARM_IMAGE, describeWeatherCode } from '../data/farmData';
import type {
  CropScanRecord,
  IrrigationZone,
  LocationOption,
  NavSection,
  WeatherData,
} from '../types';
import { ResilientImage } from './ResilientImage';

interface OverviewViewProps {
  location: LocationOption;
  weather: WeatherData | null;
  weatherLoading: boolean;
  zones: IrrigationZone[];
  scans: CropScanRecord[];
  onNavigate: (section: NavSection) => void;
  onToggleZoneValve: (zoneId: string) => Promise<void>;
}

const STARTER_QUESTIONS = [
  'Should I irrigate tomatoes tonight given today’s humidity?',
  'Is tomorrow’s wind window safe for foliar spraying?',
  'How should I adjust nitrogen side-dressing after rain?',
];

export function OverviewView({
  location,
  weather,
  weatherLoading,
  zones,
  scans,
  onNavigate,
  onToggleZoneValve,
}: OverviewViewProps) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const totalAreaHa = zones.reduce((sum, z) => sum + z.areaHa, 0);
  const avgMoisture =
    zones.length > 0
      ? zones.reduce((sum, z) => sum + z.soilMoisturePct, 0) / zones.length
      : 0;
  const avgTarget =
    zones.length > 0
      ? zones.reduce((sum, z) => sum + z.targetMoisturePct, 0) / zones.length
      : 0;
  const moistureDelta = avgMoisture - avgTarget;

  const todayEt0 = weather?.daily.et0_fao_evapotranspiration?.[0];
  const waterBalance7d = weather?.agronomicInsights.waterBalance7dMm;
  const sprayingStatus = weather?.agronomicInsights.sprayingStatus ?? 'Favorable';
  const latestScan = scans[0];

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch('/api/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to reach agronomic advisor.');
      }
      setAnswer(data.answer);
      setQuestion('');
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to reach agronomic advisor.');
    } finally {
      setAsking(false);
    }
  }

  async function handleToggle(id: string) {
    setTogglingId(id);
    try {
      await onToggleZoneValve(id);
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-10">
      {/* Balanced 2-Column Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-[#DCE2D9] rounded-xl p-6 sm:p-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#4D5E53]">
              <span>
                {location.name}
                {location.admin1 ? `, ${location.admin1}` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{totalAreaHa.toFixed(1)} ha monitored</span>
              <span aria-hidden="true">·</span>
              <span>{zones.length} active irrigation blocks</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#132018] leading-[1.12] headline-balance max-w-2xl">
              Precision crop analysis, automated irrigation, and local field weather.
            </h1>

            <p className="text-[15px] leading-relaxed text-[#4D5E53] max-w-[64ch]">
              Inspect leaf health with real-time vision diagnostics, balance root-zone moisture
              against reference evapotranspiration, and plan field operations around localized
              microclimate forecasts.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-[#EAEFEA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('crop-analysis')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Crop Scanner</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('irrigation')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#132018] bg-[#EFF2EC] hover:bg-[#E2E8DF] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Manage Irrigation</span>
              </button>
            </div>

            {weather && (
              <div className="text-xs text-[#4D5E53] font-mono tabular-nums whitespace-nowrap shrink-0">
                {weather.current.temperature_2m.toFixed(1)}°C ·{' '}
                {describeWeatherCode(weather.current.weather_code)} · Wind{' '}
                {Math.round(weather.current.wind_speed_10m)} km/h
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-[#DCE2D9] min-h-[260px]">
          <ResilientImage
            src={HERO_FARM_IMAGE}
            alt="Aerial view of irrigated precision crop rows"
            className="w-full h-full lg:h-full object-cover"
            fallbackLabel="Precision Crop Field Overview"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-6">
            <div className="text-xs text-white/80 font-mono tabular-nums">
              {location.latitude.toFixed(2)}°N, {location.longitude.toFixed(2)}°E
            </div>
            <div className="text-sm font-medium text-white mt-1">
              {latestScan
                ? `Latest Scan: ${latestScan.cropType} — ${latestScan.result.diagnosisTitle}`
                : 'Field Telemetry Synchronized'}
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Metric Strip */}
      <section
        aria-label="Key farm metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#DCE2D9] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#DCE2D9]"
      >
        <div className="p-6">
          <div className="text-xs font-medium text-[#4D5E53]">Root-Zone Moisture Avg</div>
          <div className="mt-2 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-[#132018]">
              {avgMoisture.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#6C7C71] ml-1.5">% VWC</span>
          </div>
          <div
            className={`mt-2 text-xs font-medium ${
              moistureDelta < -5 ? 'text-[#B45309]' : 'text-[#15803D]'
            }`}
          >
            {moistureDelta >= 0 ? `+${moistureDelta.toFixed(1)}% vs target` : `${moistureDelta.toFixed(1)}% vs target`}
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-[#4D5E53]">Reference ET₀ Today</div>
          <div className="mt-2 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-[#132018]">
              {weatherLoading ? '—' : typeof todayEt0 === 'number' ? todayEt0.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-mono text-[#6C7C71] ml-1.5">mm/day</span>
          </div>
          <div className="mt-2 text-xs text-[#6C7C71]">
            {weather ? `Dew point ${weather.current.dew_point_2m.toFixed(1)}°C` : 'Loading station data'}
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-[#4D5E53]">7-Day Water Balance</div>
          <div className="mt-2 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-[#132018]">
              {weatherLoading
                ? '—'
                : typeof waterBalance7d === 'number'
                ? `${waterBalance7d > 0 ? '+' : ''}${waterBalance7d.toFixed(1)}`
                : '—'}
            </span>
            <span className="text-xs font-mono text-[#6C7C71] ml-1.5">mm net</span>
          </div>
          <div className="mt-2 text-xs text-[#6C7C71] font-mono tabular-nums">
            {weather
              ? `${weather.agronomicInsights.totalPrecip7dMm} mm rain vs ${weather.agronomicInsights.totalEt07dMm} mm ET₀`
              : 'Precipitation minus ET₀'}
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-[#4D5E53]">Foliar Spray Window</div>
          <div className="mt-2 flex items-baseline">
            <span
              className={`text-2xl font-display font-semibold ${
                sprayingStatus === 'Favorable'
                  ? 'text-[#15803D]'
                  : sprayingStatus === 'Caution'
                  ? 'text-[#B45309]'
                  : 'text-[#B91C1C]'
              }`}
            >
              {sprayingStatus === 'Favorable'
                ? '● Favorable'
                : sprayingStatus === 'Caution'
                ? '▲ Caution'
                : '■ Hold'}
            </span>
          </div>
          <div className="mt-2 text-xs text-[#4D5E53] line-clamp-2">
            {weather?.agronomicInsights.sprayingReason || 'Evaluating local wind and rainfall'}
          </div>
        </div>
      </section>

      {/* Lower Operational Grid: Field Zones Table + AI Agronomist Assistant */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-[#DCE2D9] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EAEFEA] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#132018]">
                Active Field Blocks
              </h2>
              <p className="text-xs text-[#6C7C71]">
                Live soil moisture telemetry and quick valve overrides
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('irrigation')}
              className="text-xs font-medium text-[#15803D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full Schedule
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAEFEA] text-xs font-medium text-[#6C7C71] bg-[#FAFBF9]">
                  <th className="py-3 px-6">Zone / Crop</th>
                  <th className="py-3 px-4 text-right">Moisture</th>
                  <th className="py-3 px-4 text-right">Target</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-6 text-right">Valve</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFEA] text-sm">
                {zones.map((zone) => {
                  const isIrrigating = zone.mode === 'Irrigating';
                  const isLow = zone.soilMoisturePct < zone.targetMoisturePct - 5;
                  return (
                    <tr key={zone.id} className="hover:bg-[#F7F8F5] transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-[#132018]">{zone.name}</div>
                        <div className="text-xs text-[#6C7C71]">
                          {zone.crop} · {zone.areaHa} ha · {zone.method}
                        </div>
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono tabular-nums font-medium ${
                          isLow ? 'text-[#B45309]' : 'text-[#132018]'
                        }`}
                      >
                        {zone.soilMoisturePct}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#6C7C71]">
                        {zone.targetMoisturePct}%
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            isIrrigating
                              ? 'text-[#15803D]'
                              : zone.mode === 'Paused'
                              ? 'text-[#6C7C71]'
                              : 'text-[#132018]'
                          }
                        >
                          {isIrrigating
                            ? '● Irrigating'
                            : zone.mode === 'Paused'
                            ? '○ Paused'
                            : `◷ ${zone.nextRunTime}`}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          disabled={togglingId === zone.id}
                          onClick={() => handleToggle(zone.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isIrrigating
                              ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                              : 'bg-[#EFF2EC] text-[#132018] hover:bg-[#DCE5D8]'
                          }`}
                        >
                          {togglingId === zone.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Droplets className="w-3.5 h-3.5" />
                          )}
                          <span>{isIrrigating ? 'Stop' : 'Irrigate'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Field Agronomist Assistant */}
        <div className="lg:col-span-5 bg-white border border-[#DCE2D9] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#132018]">
              <Sprout className="w-5 h-5 text-[#15803D]" />
              <h2 className="font-display text-lg font-semibold">Field Agronomist Advisor</h2>
            </div>
            <p className="mt-1 text-xs text-[#6C7C71]">
              Ask about irrigation timing, nutrient management, or pest pressure using your live
              local weather and field zones.
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {STARTER_QUESTIONS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={asking}
                  onClick={() => submitQuestion(prompt)}
                  className="text-left text-xs text-[#35523E] bg-[#F7F8F5] hover:bg-[#EAEFEA] border border-[#E2E7E0] rounded-lg px-3.5 py-2.5 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {askError && (
              <div className="mt-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                {askError}
              </div>
            )}

            {answer && (
              <div className="mt-4 p-4 rounded-lg bg-[#F7F8F5] border border-[#DCE2D9] text-sm leading-relaxed text-[#132018] whitespace-pre-line">
                {answer}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(question);
            }}
            className="mt-5 pt-4 border-t border-[#EAEFEA] flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a field question..."
              className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {asking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Ask</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
