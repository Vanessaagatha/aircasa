/**
 * Machine learning service — forecasts from manual / scenario inputs and model evaluation results.
 *
 * - Persistence baseline: computed here in the browser (it needs no training).
 * - Linear Regression, Random Forest, Gradient Boosting: served by the FastAPI backend
 *   (backend/main.py) after `python backend/train_models.py` has produced the model files.
 * - Demo formula: a labelled, hand-written formula for demonstrations; never presented as ML.
 *
 * Model evaluation results (MAE, RMSE, permutation importance, test predictions) are ONLY
 * read from the backend. When they are not available the UI shows labelled placeholders.
 */
import { round, sleep } from '@/lib/utils'
import { API_PATHS, ApiError, apiRequest } from './apiClient'
import type { DataContext } from './environmentService'
import {
  CONFIG_LETTER,
  DEMO_FORMULA,
  FEATURE_CONFIGS,
  FEATURES,
  MODEL_BY_ID,
  dewPointC,
  requiredInputs,
  validateInputs,
  type FeatureConfigId,
  type FeatureRanges,
  type ForecastInputs,
  type ForecastMethod,
  type InputIssue,
  type ModelId,
} from '@/features/ml/models'

export interface FeatureUsed {
  label: string
  column: string
  value: string
}

export interface ForecastResult {
  status: 'ok' | 'unavailable' | 'invalid'
  method: ForecastMethod
  config: FeatureConfigId
  methodName: string
  /** where the number was produced */
  source: 'browser-baseline' | 'backend-model' | 'demo-formula'
  currentTempC: number | null
  predictedTempC: number | null
  deltaC: number | null
  horizonMinutes: 60
  generatedAt: string
  modelVersion: string | null
  featuresUsed: FeatureUsed[]
  issues: InputIssue[]
  /** extrapolation warnings returned by the backend */
  warnings: string[]
  message?: string
}

/** Trained models come from the backend in API mode, or in demo mode when "Use trained models" is switched on. */
export function usesMlBackend(ctx: DataContext): boolean {
  return ctx.dataMode === 'api' || ctx.mlBackend === true
}

function featuresUsed(method: ForecastMethod, config: FeatureConfigId, inputs: ForecastInputs): FeatureUsed[] {
  const list: FeatureUsed[] = requiredInputs(method, config).map((k) => ({
    label: FEATURES[k].label,
    column: FEATURES[k].datasetColumn,
    value: inputs[k] == null ? '—' : `${inputs[k]} ${FEATURES[k].unit}`,
  }))
  if (method !== 'persistence' && method !== 'demo-formula' && (config === 'indoor-outdoor' || config === 'full') && inputs.outdoorTempC != null && inputs.outdoorHumidityPct != null) {
    list.push({ label: 'Outdoor dew point (derived)', column: 'Tdewpoint', value: `${round(dewPointC(inputs.outdoorTempC, inputs.outdoorHumidityPct))} °C` })
  }
  return list
}

function methodName(method: ForecastMethod): string {
  return method === 'demo-formula' ? DEMO_FORMULA.name : MODEL_BY_ID[method].name
}

/** Produce one 60-minute-ahead forecast. Never throws for expected problems; returns a status instead. */
export async function runForecast(
  ctx: DataContext,
  method: ForecastMethod,
  config: FeatureConfigId,
  inputs: ForecastInputs,
  ranges?: FeatureRanges | null,
): Promise<ForecastResult> {
  const issues = validateInputs(inputs, method, config, ranges)
  const base = {
    method,
    config,
    methodName: methodName(method),
    currentTempC: inputs.indoorTempC,
    horizonMinutes: 60 as const,
    generatedAt: new Date().toISOString(),
    featuresUsed: featuresUsed(method, config, inputs),
    issues,
    warnings: [] as string[],
  }
  if (issues.some((i) => i.level === 'error')) {
    return { ...base, status: 'invalid', source: method === 'persistence' ? 'browser-baseline' : method === 'demo-formula' ? 'demo-formula' : 'backend-model', predictedTempC: null, deltaC: null, modelVersion: null, message: 'Fix the highlighted inputs to generate a forecast.' }
  }
  const cur = inputs.indoorTempC as number

  if (method === 'persistence') {
    return { ...base, status: 'ok', source: 'browser-baseline', predictedTempC: round(cur, 2), deltaC: 0, modelVersion: 'baseline' }
  }

  if (method === 'demo-formula') {
    const out = inputs.outdoorTempC as number
    const pred = cur + 0.6 * (inputs.recentChangeC ?? 0) + 0.12 * (out - cur)
    return { ...base, status: 'ok', source: 'demo-formula', predictedTempC: round(pred, 2), deltaC: round(pred - cur, 2), modelVersion: 'demo' }
  }

  // Trained ML models live on the backend.
  if (!usesMlBackend(ctx)) {
    await sleep(150)
    return {
      ...base,
      status: 'unavailable',
      source: 'backend-model',
      predictedTempC: null,
      deltaC: null,
      modelVersion: null,
      message:
        'Trained models are served by the AirCasa backend. Run backend/train_models.py, start the FastAPI server, then turn on “Use trained models from the backend” in Settings → Data sources.',
    }
  }
  try {
    const raw = await apiRequest<{ predicted_temp_c: number; model_version?: string; warnings?: string[] }>(ctx.apiBaseUrl, API_PATHS.mlPredict, {
      method: 'POST',
      body: JSON.stringify({
        model: method,
        feature_config: config,
        inputs: {
          indoor_temp_c: inputs.indoorTempC,
          indoor_humidity_pct: inputs.indoorHumidityPct,
          outdoor_temp_c: inputs.outdoorTempC,
          outdoor_humidity_pct: inputs.outdoorHumidityPct,
          wind_speed_ms: inputs.windSpeedMs,
          recent_change_c: inputs.recentChangeC,
          hour_of_day: inputs.hourOfDay,
        },
      }),
      timeoutMs: 15000,
    })
    const pred = Number(raw.predicted_temp_c)
    if (!Number.isFinite(pred)) throw new ApiError('The backend returned an invalid prediction.', 'parse')
    return {
      ...base,
      status: 'ok',
      source: 'backend-model',
      predictedTempC: round(pred, 2),
      deltaC: round(pred - cur, 2),
      modelVersion: raw.model_version ?? null,
      warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
    }
  } catch (e) {
    if (e instanceof ApiError && (e.status === 503 || e.status === 404)) {
      return {
        ...base,
        status: 'unavailable',
        source: 'backend-model',
        predictedTempC: null,
        deltaC: null,
        modelVersion: null,
        message: `${methodName(method)} (Config ${CONFIG_LETTER[config]}, ${FEATURE_CONFIGS[config].short}) is not available on the backend: ${e.message}. Run backend/train_models.py.`,
      }
    }
    throw e
  }
}

// ---------------------------------------------------------------- evaluation results

export interface MetricRow {
  model: ModelId
  config: FeatureConfigId
  split: 'validation' | 'test'
  mae: number
  rmse: number
  /** mean residual, predicted − actual (°C); pipeline v2+ */
  bias?: number
  /** 90th percentile of the absolute error (°C); pipeline v2+ */
  p90AbsError?: number
  n: number
}

export interface ImportanceRow {
  model: ModelId
  config: FeatureConfigId
  feature: string
  importanceMean: number
  importanceStd: number
}

export interface PredictionSeries {
  model: ModelId
  config: FeatureConfigId
  /** test-set sample: timestamp, actual T2(t+60), predicted */
  points: { t: string; actual: number; predicted: number }[]
  /** histogram of test residuals (predicted − actual), °C */
  residualBins: { from: number; to: number; count: number }[]
}

export interface ModelResults {
  pipelineVersion?: number
  generatedAt: string
  targetTransform?: string
  randomState?: number
  environment?: Record<string, string>
  dataQuality?: { rows: number; columns: number; missingValues: number; duplicateRows: number; duplicateTimestamps: number; irregularSteps: number; pairs: number }
  featureRanges?: FeatureRanges
  hyperparameters?: Partial<Record<ModelId, string>>
  /** same estimators trained on the absolute target (pipeline v1 formulation), for comparison only */
  ablation?: (MetricRow & { target: 'absolute' })[]
  extrapolation?: {
    trainMaxT2: number
    testRowsAboveTrainMax: number
    byModel: { model: ModelId; config: FeatureConfigId | '—'; maeInRange: number; maeAboveRange: number | null }[]
  }
  dataset: string
  target: string
  horizonMinutes: number
  split: {
    train: number
    validation: number
    test: number
    rows: { train: number; validation: number; test: number }
    periods: { train: [string, string]; validation: [string, string]; test: [string, string] }
  }
  features: Partial<Record<FeatureConfigId, string[]>>
  metrics: MetricRow[]
  importance: ImportanceRow[]
  predictions: PredictionSeries[]
  selected: { model: ModelId; config: FeatureConfigId; criterion: string } | null
}

/** Returns null in demo mode or when the backend has no results yet (the UI then shows placeholders). */
export async function getModelResults(ctx: DataContext): Promise<ModelResults | null> {
  if (!usesMlBackend(ctx)) {
    await sleep(120)
    return null
  }
  try {
    return await apiRequest<ModelResults>(ctx.apiBaseUrl, API_PATHS.mlResults, { timeoutMs: 15000 })
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 503)) return null
    throw e
  }
}

// ---------------------------------------------------------------- side-by-side comparison

export interface ComparisonRow {
  method: ModelId
  result: ForecastResult | null
  error: string | null
  validation: MetricRow | null
  test: MetricRow | null
}

/** Runs every method on the same inputs and pairs each forecast with its held-out accuracy. */
export async function compareMethods(
  ctx: DataContext,
  config: FeatureConfigId,
  inputs: ForecastInputs,
  results: ModelResults | null,
): Promise<ComparisonRow[]> {
  const methods: ModelId[] = ['persistence', 'linear-regression', 'random-forest', 'gradient-boosting']
  const metric = (m: ModelId, split: 'validation' | 'test') =>
    results?.metrics.find((r) => r.model === m && r.split === split && (m === 'persistence' || r.config === config)) ?? null
  return Promise.all(
    methods.map(async (method) => {
      try {
        const result = await runForecast(ctx, method, config, inputs, results?.featureRanges)
        return { method, result, error: null, validation: metric(method, 'validation'), test: metric(method, 'test') }
      } catch (e) {
        return { method, result: null, error: e instanceof Error ? e.message : String(e), validation: metric(method, 'validation'), test: metric(method, 'test') }
      }
    }),
  )
}
