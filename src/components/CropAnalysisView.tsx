import { useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Trash2, Upload } from 'lucide-react';
import { CROP_SAMPLE_PRESETS, describeWeatherCode } from '../data/farmData';
import type {
  CropAnalysisResult,
  CropHealthStatus,
  CropScanRecord,
  IrrigationZone,
  LocationOption,
  WeatherData,
} from '../types';
import { ResilientImage } from './ResilientImage';

interface CropAnalysisViewProps {
  location: LocationOption;
  weather: WeatherData | null;
  zones: IrrigationZone[];
  scans: CropScanRecord[];
  onScanSaved: (record: CropScanRecord) => void;
  onScanDeleted: (scanId: string) => Promise<void>;
}

async function imageUrlToBase64(url: string): Promise<{ base64: string; mimeType: string }> {
  const response = await fetch(url);
  const blob = await response.blob();
  const mimeType = blob.type || 'image/jpeg';
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve({ base64: result, mimeType });
    };
    reader.onerror = () => reject(new Error('Failed to read sample image data.'));
    reader.readAsDataURL(blob);
  });
}

function StatusLabel({ status }: { status: CropHealthStatus }) {
  if (status === 'Healthy') {
    return <span className="text-sm font-semibold text-[#15803D]">● Healthy</span>;
  }
  if (status === 'Watch') {
    return <span className="text-sm font-semibold text-[#B45309]">▲ Watch</span>;
  }
  return <span className="text-sm font-semibold text-[#B91C1C]">■ Action Required</span>;
}

export function CropAnalysisView({
  location,
  weather,
  zones,
  scans,
  onScanSaved,
  onScanDeleted,
}: CropAnalysisViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(CROP_SAMPLE_PRESETS[0].id);
  const [previewUrl, setPreviewUrl] = useState<string>(CROP_SAMPLE_PRESETS[0].imageUrl);
  const [uploadedBase64, setUploadedBase64] = useState<string | null>(null);
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [cropType, setCropType] = useState<string>(CROP_SAMPLE_PRESETS[0].cropType);
  const [plotName, setPlotName] = useState<string>(CROP_SAMPLE_PRESETS[0].plotName);
  const [symptoms, setSymptoms] = useState<string>(CROP_SAMPLE_PRESETS[0].symptoms);

  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<CropAnalysisResult | null>(
    scans[0]?.result ?? null
  );
  const [activeMeta, setActiveMeta] = useState<{ cropType: string; plotName: string; timestamp: string }>({
    cropType: scans[0]?.cropType ?? CROP_SAMPLE_PRESETS[0].cropType,
    plotName: scans[0]?.plotName ?? CROP_SAMPLE_PRESETS[0].plotName,
    timestamp: scans[0]?.timestamp ?? 'Ready to inspect',
  });
  const [statusFilter, setStatusFilter] = useState<'All' | CropHealthStatus>('All');

  function handlePresetSelect(presetId: string) {
    const found = CROP_SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setPreviewUrl(found.imageUrl);
    setUploadedBase64(null);
    setCropType(found.cropType);
    setPlotName(found.plotName);
    setSymptoms(found.symptoms);
    setError(null);
  }

  function handleFileChange(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a JPEG, PNG, or WebP crop photograph.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setSelectedPresetId('');
      setPreviewUrl(dataUrl);
      setUploadedBase64(dataUrl);
      setUploadedMime(file.type);
      setError(null);
    };
    reader.readAsDataURL(file);
  }

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    setAnalyzing(true);
    setError(null);

    try {
      let imageBase64 = uploadedBase64 ?? '';
      let mimeType = uploadedMime;

      if (!imageBase64 && previewUrl) {
        const converted = await imageUrlToBase64(previewUrl);
        imageBase64 = converted.base64;
        mimeType = converted.mimeType;
      }

      const weatherContext = weather
        ? `${weather.current.temperature_2m.toFixed(1)}°C, ${weather.current.relative_humidity_2m}% RH, ${describeWeatherCode(
            weather.current.weather_code
          )}, Wind ${Math.round(weather.current.wind_speed_10m)} km/h`
        : '';

      const response = await fetch('/api/crop/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          previewUrl: previewUrl.startsWith('/src/assets/images/') ? previewUrl : undefined,
          cropType,
          plotName,
          symptoms,
          locationName: `${location.name}, ${location.country}`,
          weatherContext,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Crop analysis failed.');
      }

      setActiveResult(data.result);
      setActiveMeta({
        cropType: data.record.cropType,
        plotName: data.record.plotName,
        timestamp: data.record.timestamp,
      });
      onScanSaved(data.record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze crop sample.');
    } finally {
      setAnalyzing(false);
    }
  }

  const filteredScans =
    statusFilter === 'All'
      ? scans
      : scans.filter((scan) => scan.result.healthStatus === statusFilter);

  return (
    <div className="space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCE2D9] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#132018]">
            Real-Time Crop Analysis
          </h1>
          <p className="mt-1 text-sm text-[#4D5E53]">
            Upload field foliage imagery or inspect a sample plot to detect disease lesions,
            nutrient deficiencies, and moisture stress.
          </p>
        </div>
        <div className="text-xs text-[#6C7C71] font-mono tabular-nums whitespace-nowrap">
          {scans.length} saved inspection{scans.length === 1 ? '' : 's'}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Image & Field Sample Input */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 bg-white border border-[#DCE2D9] rounded-xl p-6 space-y-5"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#132018]">Crop Specimen Image</label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] hover:underline cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className="relative aspect-[4/3] w-full rounded-lg overflow-hidden border border-[#DCE2D9] bg-[#F7F8F5] cursor-pointer group"
            >
              <ResilientImage
                src={previewUrl}
                alt={cropType || 'Selected crop leaf specimen'}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-2 px-3 py-1.5 bg-white text-[#132018] text-xs font-medium rounded-md">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Replace Photo</span>
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-[#4D5E53] mb-2">
              Or select a captured field sample
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {CROP_SAMPLE_PRESETS.map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetSelect(preset.id)}
                    className={`text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#15803D] ring-1 ring-[#15803D]'
                        : 'border-[#DCE2D9] hover:border-[#94A89A]'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden">
                      <ResilientImage
                        src={preset.imageUrl}
                        alt={preset.label}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-2 bg-white text-[11px] font-medium text-[#132018] truncate">
                      {preset.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="crop-type" className="block text-xs font-medium text-[#4D5E53] mb-1.5">
                Crop / Cultivar
              </label>
              <input
                id="crop-type"
                type="text"
                value={cropType}
                onChange={(e) => setCropType(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
            </div>

            <div>
              <label htmlFor="plot-name" className="block text-xs font-medium text-[#4D5E53] mb-1.5">
                Field Block
              </label>
              <select
                id="plot-name"
                value={plotName}
                onChange={(e) => setPlotName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.name}>
                    {z.name}
                  </option>
                ))}
                <option value="Custom Inspection Plot">Custom Inspection Plot</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="symptoms" className="block text-xs font-medium text-[#4D5E53] mb-1.5">
              Field Notes & Observed Symptoms
            </label>
            <textarea
              id="symptoms"
              rows={3}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="Describe leaf spots, yellowing pattern, wilting, or pest presence..."
              className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#DCE2D9] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing Foliage & Weather Context...</span>
              </>
            ) : (
              <span>Run Crop Analysis</span>
            )}
          </button>
        </form>

        {/* Right: Structured Agronomic Diagnosis Report */}
        <div className="lg:col-span-7 bg-white border border-[#DCE2D9] rounded-xl p-6 sm:p-8">
          {!activeResult ? (
            <div className="py-16 text-center text-sm text-[#6C7C71]">
              Select a field specimen and run analysis to view pathological diagnosis and field actions.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#EAEFEA]">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6C7C71]">
                    <span>{activeMeta.plotName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeMeta.cropType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{activeMeta.timestamp}</span>
                  </div>
                  <h2 className="mt-1.5 font-display text-2xl font-bold text-[#132018]">
                    {activeResult.diagnosisTitle}
                  </h2>
                </div>
                <StatusLabel status={activeResult.healthStatus} />
              </div>

              <p className="text-[15px] leading-relaxed text-[#2C3B32]">{activeResult.summary}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6C7C71]">
                    Visual Indicators
                  </h3>
                  <ul className="space-y-2 text-sm text-[#132018]">
                    {activeResult.visualIndicators.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#15803D] mt-1">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6C7C71]">
                    Likely Drivers
                  </h3>
                  <ul className="space-y-2 text-sm text-[#132018]">
                    {activeResult.likelyCauses.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#4D5E53] mt-1">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-5 border-t border-[#EAEFEA] space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6C7C71]">
                  Immediate Field Actions (Next 24–72 Hours)
                </h3>
                <ul className="space-y-2.5">
                  {activeResult.immediateActions.map((action, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-[#132018]">
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                      <span>{action}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-[#EAEFEA]">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6C7C71] mb-1.5">
                    Irrigation Adjustment
                  </h3>
                  <p className="text-sm text-[#2C3B32] leading-relaxed">
                    {activeResult.irrigationAdvice}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6C7C71] mb-1.5">
                    Preventive Follow-Up
                  </h3>
                  <p className="text-sm text-[#2C3B32] leading-relaxed">
                    {activeResult.preventiveCare}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Persisted Inspection History */}
      <section className="bg-white border border-[#DCE2D9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAEFEA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#132018]">
              Inspection History
            </h2>
            <p className="text-xs text-[#6C7C71]">
              Persisted crop diagnostic logs stored on the server
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFF2EC] rounded-lg self-start sm:self-auto">
            {(['All', 'Healthy', 'Watch', 'Action Required'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-white text-[#132018] shadow-xs'
                    : 'text-[#4D5E53] hover:text-[#132018]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredScans.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6C7C71]">
            No crop inspections match this status filter.
          </div>
        ) : (
          <div className="divide-y divide-[#EAEFEA]">
            {filteredScans.map((scan) => (
              <div
                key={scan.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F7F8F5] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveResult(scan.result);
                    setActiveMeta({
                      cropType: scan.cropType,
                      plotName: scan.plotName,
                      timestamp: scan.timestamp,
                    });
                    if (scan.imageUrl) {
                      setPreviewUrl(scan.imageUrl);
                    }
                  }}
                  className="flex items-center gap-4 text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="w-16 h-12 rounded-md overflow-hidden border border-[#DCE2D9] shrink-0">
                    <ResilientImage
                      src={scan.imageUrl}
                      alt={scan.cropType}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[#132018] truncate">
                      {scan.result.diagnosisTitle}
                    </div>
                    <div className="text-xs text-[#6C7C71] truncate">
                      {scan.cropType} · {scan.plotName} · {scan.timestamp}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-4 shrink-0">
                  <StatusLabel status={scan.result.healthStatus} />
                  <button
                    type="button"
                    aria-label={`Delete scan ${scan.result.diagnosisTitle}`}
                    onClick={() => onScanDeleted(scan.id)}
                    className="p-2 text-[#6C7C71] hover:text-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
