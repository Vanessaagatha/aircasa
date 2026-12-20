import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, Box, Calculator, FlaskConical, Info, Minus, RotateCcw, TriangleAlert } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Select, Skeleton } from '@/components/ui'
import { useRooms } from '@/context/RoomsContext'
import { useSettings } from '@/context/SettingsContext'
import { useCurrentWeather, useLatestReading } from '@/features/environment/useEnvironment'
import { GuidanceCard, priorityLabel } from '@/features/guidance/GuidanceCard'
import { evaluateGuidance } from '@/features/guidance/guidanceRules'
import { CONFIG_IDS, DEMO_FORMULA, FEATURE_CONFIGS, MODELS, hourOf, type FeatureConfigId, type ForecastInputs, type ForecastMethod } from '@/features/ml/models'
import { useModelResults } from '@/features/ml/useModelResults'
import { fmtDelta, fmtTemp, fmtTime } from '@/lib/format'
import { clamp, cn } from '@/lib/utils'
import { runForecast, type ForecastResult } from '@/services/mlService'
import type { Prediction, Recommendation, Room, SensorReading, WeatherData } from '@/types'

/** Every value the scenario can change. Only some of them are model inputs. */
interface Scenario {
  indoorTempC: number
  indoorHumidityPct: number
  outdoorTempC: number
  outdoorHumidityPct: number
  windSpeedMs: number
  pm25: number
  rainProbabilityPct: number
  recentChangeC: number
  hourOfDay: number
}

interface SliderDef {
  key: keyof Scenario
  label: string
  unit: string
  min: number
  max: number
  step: number
  /** which parts of AirCasa use this value */
  usedBy: string
  /** optional display format; replaces "<value> <unit>" */
  format?: (v: number) => string
}

/** 13.5 → "13:30" (or "01:30 PM"), following the 12/24-hour setting */
function clockTime(hours: number): string {
  const total = Math.round(hours * 60)
  return fmtTime(new Date(2000, 0, 1, Math.floor(total / 60) % 24, total % 60).toISOString())
}

const SLIDERS: SliderDef[] = [
  { key: 'indoorTempC', label: 'Indoor temperature', unit: '°C', min: 16, max: 40, step: 0.1, usedBy: 'All forecast methods · recommendations' },
  { key: 'indoorHumidityPct', label: 'Indoor humidity', unit: '%', min: 20, max: 100, step: 1, usedBy: 'ML models (all configs) · recommendations' },
  { key: 'outdoorTempC', label: 'Outdoor temperature', unit: '°C', min: 0, max: 45, step: 0.1, usedBy: 'ML models (Config B & D) · demo formula · recommendations' },
  { key: 'outdoorHumidityPct', label: 'Outdoor humidity', unit: '%', min: 10, max: 100, step: 1, usedBy: 'ML models (Config B & D)' },
  { key: 'windSpeedMs', label: 'Wind speed', unit: 'm/s', min: 0, max: 14, step: 0.1, usedBy: 'ML models (Config B & D)' },
  { key: 'pm25', label: 'Outdoor PM2.5', unit: 'µg/m³', min: 0, max: 250, step: 1, usedBy: 'Recommendations only (not a model input)' },
  { key: 'rainProbabilityPct', label: 'Rain probability', unit: '%', min: 0, max: 100, step: 5, usedBy: 'Recommendations only (not a model input)' },
  { key: 'recentChangeC', label: 'Indoor change over the last hour', unit: '°C', min: -3, max: 3, step: 0.1, usedBy: 'ML models (Config C & D) · demo formula' },
  { key: 'hourOfDay', label: 'Time of day', unit: 'h', min: 0, max: 23.5, step: 0.5, usedBy: 'ML models (Config C & D) · recommendations (sun-facing windows)', format: clockTime },
]

const FALLBACK: Scenario = { indoorTempC: 29, indoorHumidityPct: 70, outdoorTempC: 31, outdoorHumidityPct: 70, windSpeedMs: 2, pm25: 30, rainProbabilityPct: 20, recentChangeC: 0.3, hourOfDay: 14 }

function toInputs(s: Scenario): ForecastInputs {
  return {
    indoorTempC: s.indoorTempC,
    indoorHumidityPct: s.indoorHumidityPct,
    outdoorTempC: s.outdoorTempC,
    outdoorHumidityPct: s.outdoorHumidityPct,
    windSpeedMs: s.windSpeedMs,
    recentChangeC: s.recentChangeC,
    hourOfDay: s.hourOfDay,
  }
}

/** Build synthetic, clearly-labelled scenario objects so the same transparent rules can be re-run. */
function scenarioGuidance(room: Room, s: Scenario, f: ForecastResult | null, thresholds: Parameters<typeof evaluateGuidance>[0]['thresholds']) {
  const ts = new Date().toISOString()
  const reading: SensorReading = { roomId: room.id, timestamp: ts, temperatureC: s.indoorTempC, humidityPct: s.indoorHumidityPct, source: 'manual', sensorId: 'scenario', status: 'ok' }
  const weather: WeatherData = {
    timestamp: ts,
    locationName: 'Scenario',
    temperatureC: s.outdoorTempC,
    humidityPct: s.outdoorHumidityPct,
    condition: s.rainProbabilityPct >= 60 ? 'light-rain' : 'partly-cloudy',
    rainProbabilityPct: s.rainProbabilityPct,
    windSpeedMs: s.windSpeedMs,
    windDirectionDeg: null,
    pm25: s.pm25,
    pm25Source: 'Scenario value',
    source: 'manual',
    sourceLabel: 'What-If scenario',
  }
  const prediction: Prediction | null =
    f?.status === 'ok'
      ? {
          roomId: room.id,
          status: 'ok',
          generatedAt: f.generatedAt,
          targetTime: new Date(new Date(f.generatedAt).getTime() + 3_600_000).toISOString(),
          horizonMinutes: 60,
          currentTempC: f.currentTempC,
          predictedTempC: f.predictedTempC,
          deltaC: f.deltaC,
          intervalLowC: null,
          intervalHighC: null,
          inputs: {
            indoorTempC: s.indoorTempC,
            indoorHumidityPct: s.indoorHumidityPct,
            outdoorTempC: s.outdoorTempC,
            outdoorHumidityPct: s.outdoorHumidityPct,
            pm25: s.pm25,
            hourOfDay: Math.floor(s.hourOfDay),
            windowAreaM2: 0,
            orientation: room.orientation,
          },
          modelName: f.methodName,
          modelVersion: f.modelVersion ?? '—',
          isDemo: f.source === 'demo-formula',
        }
      : null
  return evaluateGuidance({ room, reading, weather, prediction, outlook: null, hour: Math.floor(s.hourOfDay), thresholds })
}

export default function WhatIfPage() {
  const { selectedRoom: room } = useRooms()
  if (!room) {
    return (
      <div>
        <PageHeader title="What-If Simulator" />
        <Card>
          <EmptyState
            icon={<Box className="size-5" />}
            title="Select or create a room first"
            description="Scenarios start from a room's current readings."
            action={
              <Link to="/app/rooms">
                <Button variant="primary">Go to My Room</Button>
              </Link>
            }
          />
        </Card>
      </div>
    )
  }
  return <WhatIf room={room} />
}

function WhatIf({ room }: { room: Room }) {
  const { settings } = useSettings()
  const reading = useLatestReading(room)
  const weather = useCurrentWeather()
  const results = useModelResults()
  // Until the user picks, use the model selected on validation data (if trained results are loaded), else the baseline.
  const [pickedMethod, setMethod] = useState<ForecastMethod | null>(null)
  const [pickedConfig, setConfig] = useState<FeatureConfigId | null>(null)
  const method: ForecastMethod = pickedMethod ?? results.data?.selected?.model ?? 'persistence'
  const config: FeatureConfigId = pickedConfig ?? results.data?.selected?.config ?? 'full'
  const ranges = results.data?.featureRanges
  const ready = !reading.loading && !weather.loading
  const [openedAt] = useState(() => Date.now())

  const original = useMemo<Scenario>(() => {
    const r = reading.data?.status === 'ok' ? reading.data : null
    const w = weather.data
    const pick = (v: number | null | undefined, k: keyof Scenario) => (v == null ? FALLBACK[k] : v)
    return {
      indoorTempC: pick(r?.temperatureC, 'indoorTempC'),
      indoorHumidityPct: pick(r?.humidityPct, 'indoorHumidityPct'),
      outdoorTempC: pick(w?.temperatureC, 'outdoorTempC'),
      outdoorHumidityPct: pick(w?.humidityPct, 'outdoorHumidityPct'),
      windSpeedMs: pick(w?.windSpeedMs, 'windSpeedMs'),
      pm25: pick(w?.pm25, 'pm25'),
      rainProbabilityPct: pick(w?.rainProbabilityPct, 'rainProbabilityPct'),
      recentChangeC: FALLBACK.recentChangeC,
      hourOfDay: Math.round(hourOf(reading.data?.timestamp ? new Date(reading.data.timestamp).getTime() : openedAt) * 2) / 2,
    }
  }, [reading.data, weather.data, openedAt])
  const usedFallback = ready && (reading.data?.status !== 'ok' || weather.data?.temperatureC == null)

  const [modified, setModified] = useState<Scenario | null>(null)
  useEffect(() => {
    if (ready && !modified) setModified(original)
  }, [ready, modified, original])
  const mod = modified ?? original

  const [fOrig, setFOrig] = useState<ForecastResult | null>(null)
  const [fMod, setFMod] = useState<ForecastResult | null>(null)
  useEffect(() => {
    if (!ready) return
    let alive = true
    const id = setTimeout(async () => {
      try {
        const [a, b] = await Promise.all([runForecast(settings, method, config, toInputs(original), ranges), runForecast(settings, method, config, toInputs(mod), ranges)])
        if (alive) {
          setFOrig(a)
          setFMod(b)
        }
      } catch {
        if (alive) {
          setFOrig(null)
          setFMod(null)
        }
      }
    }, 200)
    return () => {
      alive = false
      clearTimeout(id)
    }
  }, [ready, settings, method, config, original, mod, ranges])

  const gOrig = useMemo(() => scenarioGuidance(room, original, fOrig, settings.thresholds), [room, original, fOrig, settings.thresholds])
  const gMod = useMemo(() => scenarioGuidance(room, mod, fMod, settings.thresholds), [room, mod, fMod, settings.thresholds])
  const origIds = new Set(gOrig.recommendations.map((r) => r.ruleId))
  const modIds = new Set(gMod.recommendations.map((r) => r.ruleId))
  const added = gMod.recommendations.filter((r) => !origIds.has(r.ruleId))
  const removed = gOrig.recommendations.filter((r) => !modIds.has(r.ruleId))

  const usesConfig = method !== 'persistence' && method !== 'demo-formula'
  const changed = (k: keyof Scenario) => Math.abs(mod[k] - original[k]) > 1e-9

  return (
    <div>
      <PageHeader
        title="What-If Simulator"
        description="Change the environmental inputs and compare the forecast and recommendations against the current situation."
        actions={
          <Button size="sm" icon={<RotateCcw className="size-3.5" />} onClick={() => setModified(original)}>
            Reset to current
          </Button>
        }
      />

      <div role="note" className="mb-6 flex flex-col gap-2 rounded-2xl border border-mist-200 bg-mist-50 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
        <span className="inline-flex shrink-0 items-center gap-2 text-[13px] font-bold tracking-wide text-mist-700">
          <Calculator className="size-4" /> ILLUSTRATIVE INPUT-BASED SCENARIO ANALYSIS
        </span>
        <span className="text-[13px] leading-5 text-ink-soft">
          This shows how the selected method responds to the values you set. It is not a physical simulation. Opening windows, running fans or closing
          curtains are not model inputs, so the forecast cannot show their effect — only the inputs listed below change it.
        </span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,420px)_1fr]">
        <Card>
          <CardHeader title="Scenario inputs" description="Original value is marked on each slider." />
          <div className="space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">Forecast method</span>
                <Select value={method} onChange={(e) => setMethod(e.target.value as ForecastMethod)}>
                  {MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                  <option value="demo-formula">{DEMO_FORMULA.name}</option>
                </Select>
              </label>
              <label className={cn('block', !usesConfig && 'opacity-50')}>
                <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">Feature configuration</span>
                <Select value={config} disabled={!usesConfig} onChange={(e) => setConfig(e.target.value as FeatureConfigId)}>
                  {CONFIG_IDS.map((c) => (
                    <option key={c} value={c}>
                      {FEATURE_CONFIGS[c].label}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            {!ready ? (
              <Skeleton className="h-80 w-full" />
            ) : (
              SLIDERS.map((s) => (
                <Slider
                  key={s.key}
                  def={s}
                  value={mod[s.key]}
                  original={original[s.key]}
                  changed={changed(s.key)}
                  onChange={(v) => setModified((m) => ({ ...(m ?? original), [s.key]: v }))}
                />
              ))
            )}
            {usedFallback && (
              <p className="flex gap-2 text-xs leading-5 text-ochre-700">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                Some current readings are missing, so example starting values were used for them. Treat the “original” column as an example, not a measurement.
              </p>
            )}
            <p className="text-[11px] leading-4 text-ink-muted">
              Starting values: {settings.dataMode === 'demo' ? 'synthetic demo readings' : 'latest sensor reading and weather service'}. “Change over the last hour” starts at an
              example value of {FALLBACK.recentChangeC} °C.
            </p>
          </div>
        </Card>

        <div className="space-y-4">
          {/* Sticky on wide screens so the result stays in view while you drag the lower sliders. */}
          <Card className="xl:sticky xl:top-20 xl:z-10 xl:shadow-lift">
            <CardHeader title="Original vs modified" description={`Forecast of living-room temperature 60 minutes ahead using ${method === 'demo-formula' ? DEMO_FORMULA.name : MODELS.find((m) => m.id === method)?.name}.`} />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Outcome title="Original (current readings)" f={fOrig} recCount={gOrig.recommendations.length} />
              <Outcome title="Modified scenario" f={fMod} recCount={gMod.recommendations.length} highlight />
            </div>
            {fOrig?.status === 'ok' && fMod?.status === 'ok' && (
              <div className="border-t border-line px-5 py-4 text-[13px] text-ink-soft">
                Forecast difference (modified − original):{' '}
                <span className="tabular font-semibold text-ink">{fmtDelta((fMod.predictedTempC ?? 0) - (fOrig.predictedTempC ?? 0))}</span>
                {method === 'persistence' && <span className="text-ink-muted"> — the baseline only reacts to indoor temperature.</span>}
                {fMod.source === 'demo-formula' && <span className="text-ochre-700"> — demo formula, not a trained model.</span>}
              </div>
            )}
            {(fMod?.status !== 'ok' || fOrig?.status !== 'ok') && (fMod || fOrig) && (
              <p className="border-t border-line px-5 py-4 text-[13px] text-ochre-700">{fMod?.message ?? fOrig?.message}</p>
            )}
          </Card>

          <Card>
            <CardHeader title="How the recommendations change" description="The same transparent rules as the Recommendations page, re-run on the scenario values." />
            <div className="grid gap-3 p-5 sm:grid-cols-2">
              <ChangeList title="New in the scenario" tone="ochre" recs={added} empty="No new recommendations." />
              <ChangeList title="No longer triggered" tone="sage" recs={removed} empty="None removed." />
            </div>
          </Card>

          {gMod.recommendations.length > 0 ? (
            <div className="space-y-3">
              <p className="text-[13px] font-semibold text-ink">Recommendations for the modified scenario</p>
              {gMod.recommendations.map((r) => (
                <GuidanceCard key={r.id} rec={r} compact />
              ))}
            </div>
          ) : (
            <Card className="p-5 text-[13px] text-ink-muted">No rule is triggered by the modified scenario.</Card>
          )}
        </div>
      </div>
    </div>
  )
}

function Slider({ def, value, original, changed, onChange }: { def: SliderDef; value: number; original: number; changed: boolean; onChange: (v: number) => void }) {
  const pct = (v: number) => ((clamp(v, def.min, def.max) - def.min) / (def.max - def.min)) * 100
  const decimals = def.step < 1 ? 1 : 0
  const show = (v: number) => (def.format ? def.format(v) : v.toFixed(decimals))
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={`s-${def.key}`} className="text-[13px] font-medium text-ink">
          {def.label}
        </label>
        <span className={cn('tabular text-[13px] font-semibold', changed ? 'text-breeze-700' : 'text-ink')}>
          {def.format ? show(value) : `${show(value)} ${def.unit}`}
          {changed && (
            <span className="ml-1.5 text-[11px] font-normal text-ink-muted">
              (was {show(original)})
            </span>
          )}
        </span>
      </div>
      <div className="relative mt-2">
        <input
          id={`s-${def.key}`}
          type="range"
          min={def.min}
          max={def.max}
          step={def.step}
          value={clamp(value, def.min, def.max)}
          aria-valuetext={def.format ? show(value) : `${show(value)} ${def.unit}`}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full accent-breeze-600"
        />
        <span aria-hidden className="pointer-events-none absolute -top-1 h-2 w-0.5 rounded bg-ink-muted/60" style={{ left: `calc(${pct(original)}% - 1px)` }} title="Original" />
      </div>
      <p className="mt-0.5 text-[11px] text-ink-muted">Used by: {def.usedBy}</p>
    </div>
  )
}

function Outcome({ title, f, recCount, highlight }: { title: string; f: ForecastResult | null; recCount: number; highlight?: boolean }) {
  const d = f?.deltaC ?? 0
  return (
    <div className={cn('rounded-2xl border p-4', highlight ? 'border-breeze-300 bg-breeze-50/50' : 'border-line bg-canvas/50')}>
      <p className="text-xs font-medium text-ink-muted">{title}</p>
      {!f ? (
        <Skeleton className="mt-3 h-12 w-32" />
      ) : f.status !== 'ok' ? (
        <p className="mt-3 text-[13px] text-ochre-700">{f.status === 'invalid' ? 'Inputs out of range' : 'Method unavailable'}</p>
      ) : (
        <>
          <p className="tabular mt-2 text-[13px] text-ink-soft">
            {fmtTemp(f.currentTempC)} now →
          </p>
          <p className="tabular text-[36px] leading-tight font-semibold tracking-[-0.03em] text-forecast-700">{fmtTemp(f.predictedTempC)}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-soft">
            {d > 0.1 ? <ArrowUpRight className="size-3.5 text-ochre-700" /> : d < -0.1 ? <ArrowDownRight className="size-3.5 text-mist-700" /> : <Minus className="size-3.5" />}
            {fmtDelta(f.deltaC)} in 60 min
          </p>
          {f.source === 'demo-formula' && (
            <Badge tone="ochre" icon={<FlaskConical className="size-3" />} className="mt-2">
              Demo formula
            </Badge>
          )}
          {f.issues.some((i) => i.level === 'warning') && (
            <p className="mt-2 flex gap-1 text-[11px] leading-4 text-ochre-700">
              <Info className="mt-px size-3 shrink-0" /> Outside training range — extrapolation.
            </p>
          )}
        </>
      )}
      <p className="mt-3 border-t border-line pt-2 text-xs text-ink-muted">
        {recCount} recommendation{recCount === 1 ? '' : 's'} triggered
      </p>
    </div>
  )
}

function ChangeList({ title, recs, empty, tone }: { title: string; recs: Recommendation[]; empty: string; tone: 'ochre' | 'sage' }) {
  return (
    <div className="rounded-xl bg-canvas p-3">
      <p className="text-xs font-semibold text-ink-soft">{title}</p>
      {recs.length ? (
        <ul className="mt-2 space-y-1.5">
          {recs.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 text-[13px]">
              <span className="text-ink">{r.title}</span>
              <Badge tone={tone}>{priorityLabel(r.severity)}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-ink-muted">{empty}</p>
      )}
    </div>
  )
}
