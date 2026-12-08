import { useState } from 'react';
import { Check, Droplets, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type {
  IrrigationLogEntry,
  IrrigationOptimizationResult,
  IrrigationZone,
  LocationOption,
  WeatherData,
} from '../types';

interface IrrigationViewProps {
  location: LocationOption;
  weather: WeatherData | null;
  zones: IrrigationZone[];
  logs: IrrigationLogEntry[];
  rainSkipThreshold: number;
  onUpdateThreshold: (value: number) => Promise<void>;
  onToggleValve: (zoneId: string) => Promise<void>;
  onUpdateZone: (
    zoneId: string,
    patch: Partial<Pick<IrrigationZone, 'targetMoisturePct' | 'durationMin' | 'nextRunTime' | 'mode'>>
  ) => Promise<void>;
  onAddZone: (input: {
    name: string;
    crop: string;
    areaHa: number;
    method: IrrigationZone['method'];
    targetMoisturePct: number;
    durationMin: number;
    nextRunTime: string;
    flowRateLpm: number;
    growthStage: string;
  }) => Promise<void>;
  onDeleteZone: (zoneId: string) => Promise<void>;
  onApplyRecommendations: (result: IrrigationOptimizationResult) => Promise<void>;
}

export function IrrigationView({
  location,
  weather,
  zones,
  logs,
  rainSkipThreshold,
  onUpdateThreshold,
  onToggleValve,
  onUpdateZone,
  onAddZone,
  onDeleteZone,
  onApplyRecommendations,
}: IrrigationViewProps) {
  const [optimizing, setOptimizing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [optError, setOptError] = useState<string | null>(null);
  const [optimization, setOptimization] = useState<IrrigationOptimizationResult | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newCrop, setNewCrop] = useState('');
  const [newArea, setNewArea] = useState('12');
  const [newMethod, setNewMethod] = useState<IrrigationZone['method']>('Drip Line');
  const [newTarget, setNewTarget] = useState('40');
  const [newDuration, setNewDuration] = useState('35');
  const [newStartTime, setNewStartTime] = useState('05:30');
  const [creating, setCreating] = useState(false);

  const next24hRainProb = weather
    ? Math.max(...(weather.hourly.precipitation_probability?.slice(0, 24) ?? [0]))
    : 0;
  const rainSkipActive = next24hRainProb >= rainSkipThreshold;

  const totalDailyLiters = zones.reduce((sum, z) => {
    if (z.mode === 'Paused') return sum;
    return sum + z.durationMin * z.flowRateLpm;
  }, 0);

  async function handleOptimize() {
    setOptimizing(true);
    setOptError(null);
    try {
      const res = await fetch('/api/irrigation/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to optimize irrigation schedule.');
      }
      setOptimization(data);
    } catch (err) {
      setOptError(err instanceof Error ? err.message : 'Unable to optimize schedule.');
    } finally {
      setOptimizing(false);
    }
  }

  async function handleApply() {
    if (!optimization) return;
    setApplying(true);
    try {
      await onApplyRecommendations(optimization);
      setOptimization(null);
    } finally {
      setApplying(false);
    }
  }

  async function handleCreateZone(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newCrop.trim()) return;
    setCreating(true);
    try {
      await onAddZone({
        name: newName.trim(),
        crop: newCrop.trim(),
        areaHa: Number(newArea) || 10,
        method: newMethod,
        targetMoisturePct: Number(newTarget) || 40,
        durationMin: Number(newDuration) || 35,
        nextRunTime: newStartTime || '05:30',
        flowRateLpm: 240,
        growthStage: 'Active Growth',
      });
      setNewName('');
      setNewCrop('');
      setShowAddForm(false);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DCE2D9] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#132018]">
            Automated Irrigation Scheduling
          </h1>
          <p className="mt-1 text-sm text-[#4D5E53]">
            Balance root-zone targets against live ET₀ and rainfall probabilities for{' '}
            {location.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#132018] bg-[#EFF2EC] hover:bg-[#DCE5D8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Zone</span>
          </button>

          <button
            type="button"
            disabled={optimizing || zones.length === 0}
            onClick={handleOptimize}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {optimizing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Optimize Schedule with Weather</span>
          </button>
        </div>
      </div>

      {/* Policy & Volume Summary Bar */}
      <section className="grid grid-cols-1 md:grid-cols-3 bg-white border border-[#DCE2D9] rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#DCE2D9]">
        <div className="p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4D5E53]">Rain-Skip Threshold</span>
            <span className="text-sm font-mono font-semibold tabular-nums text-[#132018]">
              {rainSkipThreshold}%
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={90}
            step={5}
            value={rainSkipThreshold}
            onChange={(e) => onUpdateThreshold(Number(e.target.value))}
            aria-label="Rain skip probability threshold"
            className="mt-3 w-full accent-[#15803D] cursor-pointer"
          />
          <div className="mt-2 text-xs text-[#6C7C71]">
            24h forecast max rain chance: <span className="font-mono tabular-nums">{next24hRainProb}%</span>
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-[#4D5E53]">Projected Daily Delivery</div>
          <div className="mt-2 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-[#132018]">
              {totalDailyLiters.toLocaleString()}
            </span>
            <span className="text-xs font-mono text-[#6C7C71] ml-1.5">L / day</span>
          </div>
          <div className="mt-2 text-xs text-[#6C7C71]">
            Across {zones.filter((z) => z.mode !== 'Paused').length} scheduled zones
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-[#4D5E53]">Weather Automation Gate</div>
          <div className="mt-2">
            <span
              className={`text-lg font-display font-semibold ${
                rainSkipActive ? 'text-[#B45309]' : 'text-[#15803D]'
              }`}
            >
              {rainSkipActive ? '▲ Rain-Skip Active' : '● Clear to Irrigate'}
            </span>
          </div>
          <div className="mt-2 text-xs text-[#6C7C71]">
            {rainSkipActive
              ? 'Upcoming precipitation exceeds threshold; defer non-critical cycles.'
              : 'Precipitation below threshold; scheduled cycles armed.'}
          </div>
        </div>
      </section>

      {/* Add Zone Inline Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateZone}
          className="bg-white border border-[#DCE2D9] rounded-xl p-6 space-y-4"
        >
          <div className="text-sm font-semibold text-[#132018]">New Irrigation Zone</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <input
              type="text"
              required
              placeholder="Zone Name (e.g., Block E · Berry Rows)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="px-3 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
            <input
              type="text"
              required
              placeholder="Crop Variety"
              value={newCrop}
              onChange={(e) => setNewCrop(e.target.value)}
              className="px-3 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
            <select
              value={newMethod}
              onChange={(e) => setNewMethod(e.target.value as IrrigationZone['method'])}
              className="px-3 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
            >
              <option value="Drip Line">Drip Line</option>
              <option value="Center Pivot">Center Pivot</option>
              <option value="Micro-Sprinkler">Micro-Sprinkler</option>
              <option value="Subsurface">Subsurface</option>
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                max={200}
                value={newArea}
                onChange={(e) => setNewArea(e.target.value)}
                title="Area (ha)"
                className="px-2.5 py-2 text-sm font-mono bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg"
              />
              <input
                type="number"
                min={20}
                max={65}
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                title="Target Moisture %"
                className="px-2.5 py-2 text-sm font-mono bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg"
              />
              <input
                type="time"
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
                title="Start Time"
                className="px-2 py-2 text-xs font-mono bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-xs font-medium text-[#4D5E53] hover:text-[#132018] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg cursor-pointer"
            >
              {creating ? 'Saving...' : 'Save Zone'}
            </button>
          </div>
        </form>
      )}

      {optError && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]">
          {optError}
        </div>
      )}

      {/* AI Optimization Proposal Panel */}
      {optimization && (
        <section className="bg-white border border-[#15803D]/40 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EAEFEA]">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#15803D]">
                Proposed Weather-Synced Schedule · Est.{' '}
                <span className="font-mono tabular-nums">
                  {Math.round(optimization.estimatedWaterSavingsPct)}%
                </span>{' '}
                Water Savings
              </div>
              <p className="mt-1 text-sm text-[#132018]">{optimization.overallStrategy}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOptimization(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#4D5E53] hover:text-[#132018] cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={applying}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{applying ? 'Applying...' : 'Apply All Recommendations'}</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#EAEFEA]">
            {optimization.zoneRecommendations.map((rec) => (
              <div
                key={rec.zoneId}
                className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-[#132018]">
                    {rec.zoneName} · {rec.recommendedAction}
                  </div>
                  <div className="text-xs text-[#4D5E53] mt-0.5">{rec.rationale}</div>
                </div>
                <div className="text-xs font-mono tabular-nums text-[#132018] whitespace-nowrap shrink-0">
                  Start {rec.suggestedStartTime} · {rec.recommendedDurationMin} min · Target{' '}
                  {rec.targetMoisturePct}%
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Zones Control Matrix */}
      <section className="bg-white border border-[#DCE2D9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAEFEA]">
          <h2 className="font-display text-lg font-semibold text-[#132018]">
            Zone Schedules & Moisture Targets
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAEFEA] text-xs font-medium text-[#6C7C71] bg-[#FAFBF9]">
                <th className="py-3 px-6">Block & Crop</th>
                <th className="py-3 px-4">Root Moisture vs Target</th>
                <th className="py-3 px-4">Start Time</th>
                <th className="py-3 px-4 text-right">Duration</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEFEA] text-sm">
              {zones.map((zone) => {
                const isIrrigating = zone.mode === 'Irrigating';
                const pctRatio = Math.min(100, Math.round((zone.soilMoisturePct / 65) * 100));
                return (
                  <tr key={zone.id} className="hover:bg-[#F7F8F5] transition-colors">
                    <td className="py-4 px-6">
                      <div className="font-medium text-[#132018]">{zone.name}</div>
                      <div className="text-xs text-[#6C7C71]">
                        {zone.crop} · {zone.growthStage} · {zone.areaHa} ha
                      </div>
                    </td>

                    <td className="py-4 px-4 min-w-[200px]">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                        <span className="font-semibold text-[#132018]">{zone.soilMoisturePct}%</span>
                        <div className="flex items-center gap-1.5 text-[#6C7C71]">
                          <span>Target:</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateZone(zone.id, {
                                targetMoisturePct: zone.targetMoisturePct - 1,
                              })
                            }
                            className="w-5 h-5 rounded bg-[#EFF2EC] hover:bg-[#DCE5D8] text-[#132018] cursor-pointer"
                            aria-label={`Decrease target moisture for ${zone.name}`}
                          >
                            -
                          </button>
                          <span className="text-[#132018] font-medium">
                            {zone.targetMoisturePct}%
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateZone(zone.id, {
                                targetMoisturePct: zone.targetMoisturePct + 1,
                              })
                            }
                            className="w-5 h-5 rounded bg-[#EFF2EC] hover:bg-[#DCE5D8] text-[#132018] cursor-pointer"
                            aria-label={`Increase target moisture for ${zone.name}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-[#EFF2EC] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            zone.soilMoisturePct < zone.targetMoisturePct - 5
                              ? 'bg-[#D97706]'
                              : 'bg-[#15803D]'
                          }`}
                          style={{ width: `${pctRatio}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-4 px-4 font-mono tabular-nums text-xs">
                      <input
                        type="time"
                        value={zone.nextRunTime}
                        onChange={(e) =>
                          onUpdateZone(zone.id, { nextRunTime: e.target.value })
                        }
                        aria-label={`Start time for ${zone.name}`}
                        className="px-2 py-1 bg-[#F7F8F5] border border-[#DCE2D9] rounded-md"
                      />
                    </td>

                    <td className="py-4 px-4 text-right font-mono tabular-nums text-xs">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateZone(zone.id, {
                              durationMin: Math.max(5, zone.durationMin - 5),
                            })
                          }
                          className="w-5 h-5 rounded bg-[#EFF2EC] hover:bg-[#DCE5D8] cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-12 text-center font-medium">{zone.durationMin}m</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateZone(zone.id, {
                              durationMin: Math.min(180, zone.durationMin + 5),
                            })
                          }
                          className="w-5 h-5 rounded bg-[#EFF2EC] hover:bg-[#DCE5D8] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </td>

                    <td className="py-4 px-4 text-xs font-medium whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateZone(zone.id, {
                            mode: zone.mode === 'Paused' ? 'Auto' : 'Paused',
                          })
                        }
                        className={`cursor-pointer ${
                          isIrrigating
                            ? 'text-[#15803D]'
                            : zone.mode === 'Paused'
                            ? 'text-[#6C7C71]'
                            : 'text-[#132018]'
                        }`}
                        title="Click to toggle Auto / Paused"
                      >
                        {isIrrigating
                          ? '● Irrigating'
                          : zone.mode === 'Paused'
                          ? '○ Paused'
                          : `◷ ${zone.mode}`}
                      </button>
                    </td>

                    <td className="py-4 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleValve(zone.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isIrrigating
                              ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                              : 'bg-[#EFF2EC] text-[#132018] hover:bg-[#DCE5D8]'
                          }`}
                        >
                          <Droplets className="w-3.5 h-3.5" />
                          <span>{isIrrigating ? 'Stop' : 'Start Now'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteZone(zone.id)}
                          aria-label={`Remove ${zone.name}`}
                          className="p-1.5 text-[#6C7C71] hover:text-[#B91C1C] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Persisted Irrigation Audit Log */}
      <section className="bg-white border border-[#DCE2D9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAEFEA]">
          <h2 className="font-display text-lg font-semibold text-[#132018]">
            Valve & Schedule Event Log
          </h2>
        </div>
        <div className="divide-y divide-[#EAEFEA]">
          {logs.slice(0, 8).map((entry) => (
            <div
              key={entry.id}
              className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs tabular-nums text-[#6C7C71] shrink-0">
                  {entry.timestamp}
                </span>
                <span className="font-medium text-[#132018]">{entry.zoneName}</span>
                <span className="text-[#4D5E53]">· {entry.action}</span>
              </div>
              <div className="text-xs text-[#6C7C71]">{entry.detail}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
