/**
 * Prediction service — the single entry point pages use for the room's automatic 60-minute forecast
 * (Overview, Recommendations, alerts banner, forecast log).
 *
 * Trained models on (Settings → "Use trained models from the backend", or API data mode):
 *   collects the room's latest reading, current weather and one hour of history, then asks
 *   POST /api/v1/ml/predict for the model selected on validation data (GET /api/v1/ml/results).
 *   The backend model predicts the 60-minute CHANGE and returns T2(t) + change; deltaC here is
 *   predicted − current. If the backend or models are unavailable the result is an explicit
 *   'model-unavailable' state — never a silent fallback to the demo formula.
 * Trained models off, demo mode: a transparent heuristic from src/data/demoEnvironment.ts,
 *   always flagged `isDemo: true` so the UI shows the demo label.
 */
import type { ForecastRecord, Prediction, PredictionInputs, Room, SensorReading, WeatherData } from '@/types'
import { demoForecastHistory, demoPrediction } from '@/data/demoEnvironment'
import { CONFIG_LETTER, FEATURE_CONFIGS, MODEL_BY_ID, hourOf, type ForecastInputs } from '@/features/ml/models'
import { windowArea } from '@/features/rooms/roomGeometry'
import { round, sleep } from '@/lib/utils'
import { API_PATHS, apiRequest } from './apiClient'
import { getCurrentWeather, getHistory, getLatestReading, type DataContext } from './environmentService'
import { mapForecasts } from './mappers'
import { getModelResults, pickRunnableModel, recentChangeFromHistory, runForecast, usesMlBackend } from './mlService'

const HOUR = 3_600_000

function unavailable(room: Room, inputs: PredictionInputs, current: number | null, status: Prediction['status'], message: string, inputsAreDemo: boolean): Prediction {
  const now = Date.now()
  return {
    roomId: room.id,
    status,
    generatedAt: new Date(now).toISOString(),
    targetTime: new Date(now + HOUR).toISOString(),
    horizonMinutes: 60,
    currentTempC: current,
    predictedTempC: null,
    deltaC: null,
    intervalLowC: null,
    intervalHighC: null,
    inputs,
    modelName: 'Trained model unavailable',
    modelVersion: '—',
    isDemo: false,
    source: 'trained-model',
    inputsAreDemo,
    message,
  }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/** Forecast for the room from the trained model selected on validation data. Never throws for expected failures. */
export async function getTrainedPrediction(ctx: DataContext, room: Room): Promise<Prediction> {
  const inputsAreDemo = ctx.dataMode === 'demo'
  const emptyInputs: PredictionInputs = {
    indoorTempC: null,
    indoorHumidityPct: null,
    outdoorTempC: null,
    outdoorHumidityPct: null,
    pm25: null,
    hourOfDay: new Date().getHours(),
    windowAreaM2: round(windowArea(room), 2),
    orientation: room.orientation,
  }

  // The "model unavailable" demo scenario simulates an outage on purpose; keep showing it (labelled as demo).
  if (inputsAreDemo && ctx.scenario === 'model-unavailable') return demoPrediction(room, ctx.scenario)

  // 1. Inputs at time t. History and weather are optional; the indoor reading is required.
  let reading: SensorReading
  try {
    reading = await getLatestReading(ctx, room)
  } catch (e) {
    return unavailable(room, emptyInputs, null, 'insufficient-data', `No indoor reading could be loaded: ${errorText(e)}`, inputsAreDemo)
  }
  const [weather, history] = await Promise.all([
    getCurrentWeather(ctx).catch((): WeatherData | null => null),
    getHistory(ctx, room, '24h').catch(() => null),
  ])
  const current = reading.status === 'ok' ? reading.temperatureC : null
  const readingTime = reading.timestamp ? new Date(reading.timestamp).getTime() : Date.now()
  const inputs: ForecastInputs = {
    indoorTempC: current,
    indoorHumidityPct: reading.status === 'ok' ? reading.humidityPct : null,
    outdoorTempC: weather?.temperatureC ?? null,
    outdoorHumidityPct: weather?.humidityPct ?? null,
    windSpeedMs: weather?.windSpeedMs ?? null,
    recentChangeC: recentChangeFromHistory(history, current, readingTime),
    hourOfDay: hourOf(readingTime),
  }
  const predInputs: PredictionInputs = {
    ...emptyInputs,
    indoorTempC: inputs.indoorTempC,
    indoorHumidityPct: inputs.indoorHumidityPct,
    outdoorTempC: inputs.outdoorTempC,
    outdoorHumidityPct: inputs.outdoorHumidityPct,
    pm25: weather?.pm25 ?? null,
    hourOfDay: new Date(readingTime).getHours(),
  }
  if (current == null) {
    return unavailable(room, predInputs, null, 'insufficient-data', 'No recent indoor reading, so the trained model cannot forecast this room.', inputsAreDemo)
  }

  // 2. Which model: the one selected on validation MAE (from the results file).
  let results
  try {
    results = await getModelResults(ctx)
  } catch (e) {
    return unavailable(room, predInputs, current, 'model-unavailable', `The AirCasa backend could not be reached at ${ctx.apiBaseUrl}. ${errorText(e)}`, inputsAreDemo)
  }
  if (!results) {
    return unavailable(room, predInputs, current, 'model-unavailable', 'The backend has no trained models yet. Run backend/train_models.py and restart the server.', inputsAreDemo)
  }
  const pick = pickRunnableModel(results, inputs)
  if (!pick) {
    return unavailable(room, predInputs, current, 'insufficient-data', 'The available readings are not enough for any trained model (indoor humidity is needed).', inputsAreDemo)
  }

  // 3. Forecast. The backend returns T2(t) + predicted 60-minute change.
  let f
  try {
    f = await runForecast(ctx, pick.model, pick.config, inputs, results.featureRanges)
  } catch (e) {
    return unavailable(room, predInputs, current, 'model-unavailable', `The forecast request failed: ${errorText(e)}`, inputsAreDemo)
  }
  if (f.status !== 'ok' || f.predictedTempC == null) {
    return unavailable(room, predInputs, current, f.status === 'invalid' ? 'insufficient-data' : 'model-unavailable', f.message ?? 'The trained model did not return a forecast.', inputsAreDemo)
  }

  const test = (model: string, config: string) => results.metrics.find((m) => m.model === model && m.config === config && m.split === 'test')?.mae ?? null
  const warnings = [...f.warnings]
  if (!warnings.length) warnings.push(...f.issues.filter((i) => i.level === 'warning').map((i) => i.message))
  return {
    roomId: room.id,
    status: 'ok',
    generatedAt: f.generatedAt,
    targetTime: new Date(new Date(f.generatedAt).getTime() + HOUR).toISOString(),
    horizonMinutes: 60,
    currentTempC: current,
    predictedTempC: f.predictedTempC,
    deltaC: round(f.predictedTempC - current, 2),
    intervalLowC: null,
    intervalHighC: null,
    inputs: predInputs,
    modelName: `${MODEL_BY_ID[pick.model].name} · Config ${CONFIG_LETTER[pick.config]} (${FEATURE_CONFIGS[pick.config].short})`,
    modelVersion: f.modelVersion ?? '—',
    isDemo: false,
    source: 'trained-model',
    inputsAreDemo,
    warnings,
    selection: {
      model: pick.model,
      config: pick.config,
      criterion: pick.fallback ? 'best runnable configuration by validation MAE (selected configuration lacked inputs)' : results.selected?.criterion ?? 'lowest validation MAE',
      fallback: pick.fallback,
      testMaeC: test(pick.model, pick.config),
      baselineTestMaeC: test('persistence', pick.config),
    },
  }
}

/**
 * Several widgets on one page (forecast card, guidance, alerts banner) ask for the same room forecast at once.
 * Share one request per room and settings for a few seconds instead of calling the model three times.
 */
const SHARED_MS = 5_000
const shared = new Map<string, { at: number; promise: Promise<Prediction> }>()

export async function getPrediction(ctx: DataContext, room: Room): Promise<Prediction> {
  // API data mode always uses the trained models (usesMlBackend), which replaced the legacy
  // POST /api/v1/predict room endpoint (still a 503 placeholder in backend/main.py).
  if (usesMlBackend(ctx)) {
    const key = [ctx.dataMode, ctx.apiBaseUrl, ctx.scenario, room.id, room.updatedAt].join('|')
    const hit = shared.get(key)
    if (hit && Date.now() - hit.at < SHARED_MS) return hit.promise
    const promise = getTrainedPrediction(ctx, room)
    shared.set(key, { at: Date.now(), promise })
    return promise
  }
  await sleep(350)
  return demoPrediction(room, ctx.scenario)
}

export async function getForecastHistory(ctx: DataContext, room: Room, hours = 24): Promise<ForecastRecord[]> {
  if (ctx.dataMode === 'demo') {
    await sleep(300)
    return demoForecastHistory(room, hours, ctx.scenario)
  }
  const raw = await apiRequest<Record<string, unknown>[]>(ctx.apiBaseUrl, API_PATHS.forecasts(room.id, hours))
  return mapForecasts(raw)
}
