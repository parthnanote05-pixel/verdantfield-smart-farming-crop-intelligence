import { useCallback, useEffect, useState } from 'react';
import { CropAnalysisView } from './components/CropAnalysisView';
import { IrrigationView } from './components/IrrigationView';
import { OverviewView } from './components/OverviewView';
import { TopNav } from './components/TopNav';
import { WeatherView } from './components/WeatherView';
import { INITIAL_IRRIGATION_ZONES, INITIAL_SCAN_HISTORY, PRESET_LOCATIONS } from './data/farmData';
import type {
  CropScanRecord,
  FarmStatePayload,
  IrrigationLogEntry,
  IrrigationOptimizationResult,
  IrrigationZone,
  LocationOption,
  NavSection,
  WeatherData,
} from './types';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [location, setLocation] = useState<LocationOption>(PRESET_LOCATIONS[0]);
  const [zones, setZones] = useState<IrrigationZone[]>(INITIAL_IRRIGATION_ZONES);
  const [logs, setLogs] = useState<IrrigationLogEntry[]>([]);
  const [scans, setScans] = useState<CropScanRecord[]>(INITIAL_SCAN_HISTORY);
  const [rainSkipThreshold, setRainSkipThreshold] = useState<number>(55);

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const applyServerState = useCallback((state: FarmStatePayload) => {
    setLocation(state.activeLocation);
    setZones(state.zones);
    setLogs(state.irrigationLogs);
    setScans(state.cropScans);
    setRainSkipThreshold(state.rainSkipThreshold);
  }, []);

  const loadForecast = useCallback(async (lat: number, lon: number) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch(`/api/weather/forecast?lat=${lat}&lon=${lon}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load localized weather data.');
      }
      setWeather(data);
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Unable to load localized weather.');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const res = await fetch('/api/farm/state');
        if (res.ok && active) {
          const data = (await res.json()) as FarmStatePayload;
          applyServerState(data);
          await loadForecast(data.activeLocation.latitude, data.activeLocation.longitude);
          return;
        }
      } catch {
        // Fallback to initial preset coordinates if state fetch fails
      }
      if (active) {
        await loadForecast(PRESET_LOCATIONS[0].latitude, PRESET_LOCATIONS[0].longitude);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [applyServerState, loadForecast]);

  async function handleSelectLocation(nextLocation: LocationOption) {
    setLocation(nextLocation);
    await fetch('/api/farm/location', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextLocation),
    });
    await loadForecast(nextLocation.latitude, nextLocation.longitude);
  }

  async function handleToggleZoneValve(zoneId: string) {
    const res = await fetch(`/api/irrigation/zones/${encodeURIComponent(zoneId)}/toggle`, {
      method: 'POST',
    });
    if (res.ok) {
      const stateRes = await fetch('/api/farm/state');
      if (stateRes.ok) {
        applyServerState(await stateRes.json());
      }
    }
  }

  async function handleUpdateZone(
    zoneId: string,
    patch: Partial<Pick<IrrigationZone, 'targetMoisturePct' | 'durationMin' | 'nextRunTime' | 'mode'>>
  ) {
    const res = await fetch(`/api/irrigation/zones/${encodeURIComponent(zoneId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  }

  async function handleAddZone(input: {
    name: string;
    crop: string;
    areaHa: number;
    method: IrrigationZone['method'];
    targetMoisturePct: number;
    durationMin: number;
    nextRunTime: string;
    flowRateLpm: number;
    growthStage: string;
  }) {
    const res = await fetch('/api/irrigation/zones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  }

  async function handleDeleteZone(zoneId: string) {
    const res = await fetch(`/api/irrigation/zones/${encodeURIComponent(zoneId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  }

  async function handleUpdateThreshold(value: number) {
    setRainSkipThreshold(value);
    const res = await fetch('/api/irrigation/policy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rainSkipThreshold: value }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  }

  async function handleApplyRecommendations(result: IrrigationOptimizationResult) {
    const res = await fetch('/api/irrigation/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) applyServerState(data.state);
    }
  }

  function handleScanSaved(record: CropScanRecord) {
    setScans((prev) => [record, ...prev]);
  }

  async function handleScanDeleted(scanId: string) {
    const res = await fetch(`/api/crop/scans/${encodeURIComponent(scanId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setScans((prev) => prev.filter((s) => s.id !== scanId));
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F5] text-[#132018]">
      <TopNav
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onPrimaryAction={() => setActiveSection('crop-analysis')}
      />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {activeSection === 'overview' && (
          <OverviewView
            location={location}
            weather={weather}
            weatherLoading={weatherLoading}
            zones={zones}
            scans={scans}
            onNavigate={setActiveSection}
            onToggleZoneValve={handleToggleZoneValve}
          />
        )}

        {activeSection === 'crop-analysis' && (
          <CropAnalysisView
            location={location}
            weather={weather}
            zones={zones}
            scans={scans}
            onScanSaved={handleScanSaved}
            onScanDeleted={handleScanDeleted}
          />
        )}

        {activeSection === 'irrigation' && (
          <IrrigationView
            location={location}
            weather={weather}
            zones={zones}
            logs={logs}
            rainSkipThreshold={rainSkipThreshold}
            onUpdateThreshold={handleUpdateThreshold}
            onToggleValve={handleToggleZoneValve}
            onUpdateZone={handleUpdateZone}
            onAddZone={handleAddZone}
            onDeleteZone={handleDeleteZone}
            onApplyRecommendations={handleApplyRecommendations}
          />
        )}

        {activeSection === 'weather' && (
          <WeatherView
            location={location}
            weather={weather}
            weatherLoading={weatherLoading}
            weatherError={weatherError}
            onSelectLocation={handleSelectLocation}
          />
        )}
      </main>

      <footer className="border-t border-[#DCE2D9] bg-white">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6C7C71]">
          <div>VerdantField · Smart Farming & Agronomic Intelligence</div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              className="hover:text-[#132018] cursor-pointer"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('crop-analysis')}
              className="hover:text-[#132018] cursor-pointer"
            >
              Crop Analysis
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('irrigation')}
              className="hover:text-[#132018] cursor-pointer"
            >
              Irrigation
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('weather')}
              className="hover:text-[#132018] cursor-pointer"
            >
              Weather
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
