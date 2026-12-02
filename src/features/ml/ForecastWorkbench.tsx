import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Cpu, FlaskConical, Minus, RotateCcw, Send, Sparkles, TriangleAlert } from 'lucide-react'
import { Badge, Button, Card, CardHeader, ErrorState, Segmented, Select, Skeleton, inputClass } from '@/components/ui'
import { useSettings } from '@/context/SettingsContext'
import { useCurrentWeather, useHistory, useLatestReading } from '@/features/environment/useEnvironment'
import { fmtDelta, fmtTemp, fmtTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { runForecast, usesMlBackend, type ForecastResult } from '@/services/mlService'
import type { Room } from '@/types'
import {
  CONFIG_IDS,
  CONFIG_LETTER,
  DEMO_FORMULA,
  FEATURE_CONFIGS,
  FEATURES,
  MODELS,
  MODEL_BY_ID,
  hourOf,
  requiredInputs,
  validateInputs,
  type FeatureConfigId,
  type ForecastInputs,
  type ForecastMethod,
  type InputKey,
} from './models'
import { HorizonChart } from './HorizonChart'
import { WhyThisPrediction } from './WhyThisPrediction'
import { useModelResults } from './useModelResults'
import { ExperimentPlaceholder, ResultBadge } from './Placeholder'
import { MethodComparison } from './MethodComparison'

const EMPTY: ForecastInputs = { indoorTempC: null, indoorHumidityPct: null, outdoorTempC: null, outdoorHumidityPct: null, windSpeedMs: null, recentChangeC: null, hourOfDay: null }
const INPUT_ORDER: InputKey[] = ['indoorTempC', 'indoorHumidityPct', 'outdoorTempC', 'outdoorHumidityPct', 'windSpeedMs', 'recentChangeC', 'hourOfDay']
const CONFIG_SHORT: Record<FeatureConfigId, string> = { indoor: 'A · Indoor', 'indoor-outdoor': 'B · +Weather', 'indoor-trend': 'C · +Trend', full: 'D · All' }

export function sourceLabel(r: ForecastResult): string {
  if (r.source === 'browser-baseline') return 'Computed in the browser (baseline, no training needed)'
  if (r.source === 'demo-formula') return 'Demo formula — not machine learning'
  return `Trained model served by the AirCasa backend${r.modelVersion ? ` (${r.modelVersion})` : ''}`
}

/**
 * The AI Forecast workbench: pick a method and feature configuration, enter (or load) environmental
 * measurements, and generate a single 60-minute-ahead forecast.
 */
export function ForecastWorkbench({ room }: { room: Room }) {
  const { settings } = useSettings()
  const demo = settings.dataMode === 'demo'
  const reading = useLatestReading(room)
  const weather = useCurrentWeather()
  const history = useHistory(room, '24h')
  const results = useModelResults()

  const [method, setMethod] = useState<ForecastMethod>('persistence')
  const [config, setConfig] = useState<FeatureConfigId>('full')
  const [inputs, setInputs] = useState<ForecastInputs>(EMPTY)
  const [touched, setTouched] = useState(false)
  const [result, setResult] = useState<ForecastResult | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const loadedInputs = useMemo<ForecastInputs>(() => {
    const current = reading.data?.status === 'ok' ? reading.data.temperatureC : null
    const readingTime = reading.data?.timestamp ? new Date(reading.data.timestamp).getTime() : Date.now()
    // "Change over the last hour" from the room's own history: the sample closest to 60 minutes before the reading.
    let recentChangeC: number | null = null
    if (current != null && history.data?.length) {
      const target = readingTime - 3_600_000
      const best = history.data
        .filter((h) => h.indoorTempC != null)
        .reduce<{ d: number; v: number } | null>((acc, h) => {
          const d = Math.abs(new Date(h.timestamp).getTime() - target)
          return !acc || d < acc.d ? { d, v: h.indoorTempC as number } : acc
        }, null)
      if (best && best.d <= 20 * 60_000) recentChangeC = Math.round((current - best.v) * 100) / 100
    }
    return {
      indoorTempC: current,
      indoorHumidityPct: reading.data?.status === 'ok' ? reading.data.humidityPct : null,
      outdoorTempC: weather.data?.temperatureC ?? null,
      outdoorHumidityPct: weather.data?.humidityPct ?? null,
      windSpeedMs: weather.data?.windSpeedMs ?? null,
      recentChangeC,
      hourOfDay: hourOf(readingTime),
    }
  }, [reading.data, weather.data, history.data])
  const sourcesReady = !reading.loading && !weather.loading && !history.loading
  const ranges = results.data?.featureRanges
  const selected = results.data?.selected ?? null
  const backend = usesMlBackend(settings)

  // Prefill the form with the room's latest reading and weather until the user edits a value.
  useEffect(() => {
    if (sourcesReady && !touched) setInputs(loadedInputs)
  }, [sourcesReady, touched, loadedInputs])

  const generate = async (m = method, c = config, inp = inputs) => {
    setRunning(true)
    setError(null)
    try {
      setNow(Date.now())
      setResult(await runForecast(settings, m, c, inp, ranges))
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)))
      setResult(null)
    } finally {
      setRunning(false)
    }
  }

  // Generate a first forecast automatically once inputs are loaded.
  useEffect(() => {
    if (sourcesReady && !touched && !result) void generate(method, config, loadedInputs)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourcesReady])

  const issues = validateInputs(inputs, method, config, ranges)
  const needed = new Set(requiredInputs(method, config))
  const hasErrors = issues.some((i) => i.level === 'error')

  const setValue = (k: keyof ForecastInputs, raw: string) => {
    setTouched(true)
    const v = raw.trim() === '' ? null : Number(raw)
    setInputs((s) => ({ ...s, [k]: v == null || Number.isNaN(v) ? null : v }))
  }

  const historyPoints = useMemo(
    () =>
      (history.data ?? [])
        .map((h) => ({ t: new Date(h.timestamp).getTime(), value: h.indoorTempC }))
        .filter((p) => p.t >= now - 6 * 3_600_000),
    [history.data, now],
  )

  const metricsFor = (split: 'validation' | 'test') =>
    results.data?.metrics.find((m) => m.model === result?.method && m.config === result?.config && m.split === split) ??
    results.data?.metrics.find((m) => m.model === result?.method && m.split === split && result?.method === 'persistence')

  const usesConfig = method !== 'persistence' && method !== 'demo-formula'

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,400px)_1fr]">
        {/* ------------------------------------------------ inputs */}
        <Card className="animate-fade-up">
          <CardHeader title="Generate a forecast" description="Choose a method, check the inputs, then generate." icon={<Cpu className="size-4" />} />
          <div className="space-y-4 p-5">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">Prediction method</span>
              <Select
                value={method}
                onChange={(e) => {
                  const m = e.target.value as ForecastMethod
                  setMethod(m)
                  void generate(m, config, inputs)
                }}
              >
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.runsIn === 'backend' ? ' (trained model, backend)' : ''}
                  </option>
                ))}
                <option value="demo-formula">{DEMO_FORMULA.name}</option>
              </Select>
            </label>

            <div className={cn(!usesConfig && 'pointer-events-none opacity-50')} aria-disabled={!usesConfig}>
              <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">Feature configuration</span>
              <Segmented<FeatureConfigId>
                ariaLabel="Feature configuration"
                size="sm"
                value={config}
                onChange={(c) => {
                  setConfig(c)
                  void generate(method, c, inputs)
                }}
                options={CONFIG_IDS.map((c) => ({ value: c, label: CONFIG_SHORT[c] }))}
              />
              <p className="mt-1.5 text-xs text-ink-muted">{usesConfig ? FEATURE_CONFIGS[config].description : 'Only used by the three machine learning models.'}</p>
            </div>

            {selected && (
              <button
                type="button"
                className="flex w-full items-start gap-2 rounded-xl border border-breeze-200 bg-breeze-50 p-3 text-left text-xs leading-5 text-breeze-700 hover:border-breeze-300"
                onClick={() => {
                  setMethod(selected.model)
                  setConfig(selected.config)
                  void generate(selected.model, selected.config, inputs)
                }}
              >
                <Sparkles className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <span className="font-semibold">Use the selected model:</span> {MODEL_BY_ID[selected.model].name}, Config {CONFIG_LETTER[selected.config]} — chosen by the
                  lowest validation error, before the test set was looked at.
                </span>
              </button>
            )}

            <div className="space-y-3 border-t border-line pt-4">
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-medium text-ink-soft">Environmental inputs at time t</p>
                <button
                  className="inline-flex items-center gap-1 text-xs font-medium text-breeze-700 hover:underline"
                  onClick={() => {
                    setTouched(false)
                    setInputs(loadedInputs)
                    void generate(method, config, loadedInputs)
                  }}
                >
                  <RotateCcw className="size-3" /> Use current {demo ? 'demo ' : ''}readings
                </button>
              </div>
              {INPUT_ORDER.map((k) => {
                const f = FEATURES[k]
                const issue = issues.find((i) => i.key === k)
                const used = needed.has(k)
                return (
                  <label key={k} className={cn('grid grid-cols-[1fr_118px] items-center gap-3', !used && 'opacity-55')}>
                    <span className="text-[13px] leading-tight text-ink">
                      {f.label}
                      <span className="block text-[11px] text-ink-muted">
                        <span className="font-mono">{f.datasetColumn}</span> · {used ? 'used' : 'not used by this method'}
                      </span>
                    </span>
                    <span className="relative">
                      <input
                        type="number"
                        inputMode="decimal"
                        step={f.step}
                        min={f.validMin}
                        max={f.validMax}
                        value={inputs[k] ?? ''}
                        onChange={(e) => setValue(k, e.target.value)}
                        aria-invalid={issue?.level === 'error'}
                        className={cn(
                          inputClass,
                          'tabular h-9 pr-11 text-right',
                          issue?.level === 'error' && 'border-clay-500 focus:border-clay-500 focus:ring-clay-100',
                          issue?.level === 'warning' && 'border-ochre-300',
                        )}
                      />
                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-ink-muted">{f.unit}</span>
                    </span>
                    {issue && (
                      <span className={cn('col-span-2 -mt-1 text-xs', issue.level === 'error' ? 'text-clay-700' : 'text-ochre-700')}>{issue.message}</span>
                    )}
                  </label>
                )
              })}
              <p className="text-[11px] leading-4 text-ink-muted">
                {touched ? 'Values edited by you (manual input).' : demo ? 'Prefilled from synthetic demo readings, not measurements.' : 'Prefilled from the latest sensor reading and weather service.'}{' '}
                The last-hour change is calculated from the room's history; time of day is the reading time.
              </p>
            </div>

            <Button variant="primary" className="w-full" disabled={hasErrors || running} onClick={() => void generate()} icon={<Send className="size-4" />}>
              {running ? 'Generating…' : 'Generate 60-minute forecast'}
            </Button>
          </div>
        </Card>

        {/* ------------------------------------------------ result */}
        <div className="space-y-4">
          {error && <ErrorState error={error} onRetry={() => void generate()} />}
          <ResultPanel result={result} running={running} />
          {!backend && (
            <p className="flex gap-2 rounded-xl border border-dashed border-line-strong bg-surface p-3 text-xs leading-5 text-ink-muted">
              <Cpu className="mt-0.5 size-3.5 shrink-0" />
              Trained models are off. Only the persistence baseline and the demo formula run in the browser. To use the trained models, start the backend and turn
              on “Use trained models from the backend” in Settings → Data sources.
            </p>
          )}
          <Card>
            <CardHeader
              title="Observed history and 60-minute forecast"
              description="The model predicts one value, at t + 60 min. Nothing is drawn in between, because no intermediate values are predicted."
            />
            <div className="p-5">
              {history.loading ? (
                <Skeleton className="h-[280px] w-full" />
              ) : (
                <HorizonChart
                  history={historyPoints}
                  now={now}
                  currentTempC={result?.currentTempC ?? inputs.indoorTempC}
                  predictedTempC={result?.status === 'ok' ? result.predictedTempC : null}
                  observedLabel={demo ? 'Observed indoor (synthetic demo data)' : 'Observed indoor temperature'}
                />
              )}
            </div>
          </Card>
        </div>
      </div>

      <MethodComparison config={config} inputs={inputs} disabled={hasErrors && issues.some((i) => i.level === 'error' && i.key === 'indoorTempC')} />

      <div className="grid gap-4 xl:grid-cols-[1fr_minmax(0,400px)]">
        <WhyThisPrediction result={result} results={results.data} />
        <Card>
          <CardHeader title="Model evaluation" description="Accuracy of the selected method on held-out data (°C, lower is better)." />
          <div className="p-5">
            {result && result.method !== 'demo-formula' && (metricsFor('validation') || metricsFor('test')) ? (
              <div className="space-y-3">
                <ResultBadge genuine />
                {(['validation', 'test'] as const).map((s) => {
                  const m = metricsFor(s)
                  return (
                    <div key={s} className="rounded-xl bg-canvas p-3">
                      <p className="text-xs font-medium text-ink-muted capitalize">{s} set {m ? `(n = ${m.n.toLocaleString()})` : ''}</p>
                      <div className="tabular mt-1 grid grid-cols-2 gap-2 text-sm">
                        <span>MAE {m ? `${m.mae.toFixed(3)} °C` : '—'}</span>
                        <span>RMSE {m ? `${m.rmse.toFixed(3)} °C` : '—'}</span>
                      </div>
                    </div>
                  )
                })}
                <p className="text-xs text-ink-muted">Loaded from the backend results file. Full comparison on the AI Model Analytics page.</p>
              </div>
            ) : result?.method === 'demo-formula' ? (
              <p className="text-[13px] leading-6 text-ink-muted">The demo formula is not a trained model and has no evaluation. It must not be reported as a result.</p>
            ) : results.loading ? (
              <Skeleton className="h-28 w-full" />
            ) : (
              <ExperimentPlaceholder title="No evaluation results yet">
                MAE and RMSE appear here once the experiments in <code className="font-mono">backend/train_models.py</code> have been run and the app is connected to the
                backend.
              </ExperimentPlaceholder>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}

function ResultPanel({ result, running }: { result: ForecastResult | null; running: boolean }) {
  if (running && !result) {
    return (
      <Card className="p-5">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-4 h-14 w-full" />
      </Card>
    )
  }
  if (!result) {
    return (
      <Card className="p-5">
        <p className="text-[13px] text-ink-muted">Waiting for inputs…</p>
      </Card>
    )
  }
  if (result.status !== 'ok') {
    return (
      <Card className="border-ochre-100 bg-ochre-50/60 p-5">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ochre-700">
          <TriangleAlert className="size-4" />
          {result.status === 'invalid' ? 'Inputs need attention' : `${result.methodName} is not available`}
        </p>
        <p className="mt-2 text-[13px] leading-5 text-ochre-700/90">{result.message}</p>
        {result.status === 'unavailable' && <p className="mt-2 text-xs text-ink-muted">Tip: the persistence baseline works without a backend.</p>}
      </Card>
    )
  }
  const d = result.deltaC ?? 0
  return (
    <Card className={cn('relative overflow-hidden p-5 transition-opacity', running && 'opacity-60')}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={result.source === 'demo-formula' ? 'ochre' : 'sage'} icon={result.source === 'demo-formula' ? <FlaskConical className="size-3" /> : undefined}>
          {result.methodName}
        </Badge>
        {result.source === 'backend-model' && <Badge tone="mist">{FEATURE_CONFIGS[result.config].short}</Badge>}
        <span className="text-xs text-ink-muted">{sourceLabel(result)}</span>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-[13px] text-ink-muted">Current temperature (t)</p>
          <p className="tabular mt-1 text-[34px] leading-none font-semibold tracking-[-0.03em]">{fmtTemp(result.currentTempC)}</p>
        </div>
        <div>
          <p className="text-[13px] text-ink-muted">Predicted at {fmtTime(new Date(new Date(result.generatedAt).getTime() + 3_600_000).toISOString())}</p>
          <p className="tabular mt-1 text-[44px] leading-none font-semibold tracking-[-0.04em] text-forecast-700">{fmtTemp(result.predictedTempC)}</p>
        </div>
        <div>
          <p className="text-[13px] text-ink-muted">Expected change</p>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={cn(
                'grid size-9 place-items-center rounded-xl',
                d > 0.1 ? 'bg-ochre-100 text-ochre-700' : d < -0.1 ? 'bg-mist-100 text-mist-700' : 'bg-canvas text-ink-soft',
              )}
            >
              {d > 0.1 ? <ArrowUpRight className="size-5" /> : d < -0.1 ? <ArrowDownRight className="size-5" /> : <Minus className="size-5" />}
            </span>
            <p className="tabular text-[30px] leading-none font-semibold">{fmtDelta(result.deltaC)}</p>
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">{d > 0.1 ? 'Expected to warm' : d < -0.1 ? 'Expected to cool' : 'Little change expected'}</p>
        </div>
      </div>
      {result.warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl bg-ochre-50 p-3 text-xs leading-5 text-ochre-700">
          {result.warnings.map((w) => (
            <li key={w}>Backend: {w}</li>
          ))}
        </ul>
      )}
      {result.issues.some((i) => i.level === 'warning') && (
        <p className="mt-4 flex gap-2 rounded-xl bg-ochre-50 p-3 text-xs leading-5 text-ochre-700">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          Some inputs are outside the range of the training data, so this forecast is an extrapolation. See “Why this prediction?”.
        </p>
      )}
    </Card>
  )
}
