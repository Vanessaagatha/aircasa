/**
 * AirCasa machine learning definitions — aligned with the research paper.
 *
 * Target: living room temperature (UCI column T2) 60 minutes ahead, built by
 * shifting T2 forward by six 10-minute observations.
 *
 * Four prediction methods are compared:
 *   - Persistence baseline (computed directly in the browser)
 *   - Linear Regression, Random Forest Regression, Gradient Boosting Regression
 *     (trained in Python with scikit-learn and served by the FastAPI backend)
 *
 * Four feature configurations are compared for every ML model:
 *   - Config A "indoor": indoor measurements only
 *   - Config B "indoor-outdoor": A + outdoor weather
 *   - Config C "indoor-trend": A + the room's change over the last hour + time of day
 *   - Config D "full": B + the room's change over the last hour + time of day
 *
 * The three ML models learn the 60-minute CHANGE in temperature and add it to the current value
 * (pipeline v2), so tree models are not capped at the warmest temperature seen in training.
 *
 * Nothing in this file contains a model result. Results only come from the
 * backend after `backend/train_models.py` has been run.
 */

export type ModelId = 'persistence' | 'linear-regression' | 'random-forest' | 'gradient-boosting'
export type FeatureConfigId = 'indoor' | 'indoor-outdoor' | 'indoor-trend' | 'full'

export const CONFIG_IDS: FeatureConfigId[] = ['indoor', 'indoor-outdoor', 'indoor-trend', 'full']

/** A demonstration formula that is NOT machine learning; only offered in the What-If simulator and demo mode. */
export type ForecastMethod = ModelId | 'demo-formula'

export interface ModelInfo {
  id: ModelId
  name: string
  short: string
  kind: 'baseline' | 'machine-learning'
  /** where the prediction is computed */
  runsIn: 'browser' | 'backend'
  principle: string
  /** non-technical explanation used in "Why this prediction?" */
  plainExplanation: string
  whySelected: string
  limitations: string
}

export const MODELS: ModelInfo[] = [
  {
    id: 'persistence',
    name: 'Persistence baseline',
    short: 'Persistence',
    kind: 'baseline',
    runsIn: 'browser',
    principle: 'Predicts that the temperature in 60 minutes will equal the current living room temperature.',
    plainExplanation:
      'This method assumes nothing changes in the next hour, so the forecast is simply the temperature right now. It is the reference that every machine learning model must beat.',
    whySelected:
      'Indoor temperature changes slowly (current and future T2 are strongly correlated, r = 0.977), so a model is only useful if it is more accurate than "no change".',
    limitations: 'Cannot anticipate any warming or cooling, so it always predicts a change of 0 °C.',
  },
  {
    id: 'linear-regression',
    name: 'Linear Regression',
    short: 'Linear',
    kind: 'machine-learning',
    runsIn: 'backend',
    principle: 'Models the future temperature as a weighted sum of the input variables plus a constant.',
    plainExplanation:
      'The model learned one weight per input from historical data. It adds up each input multiplied by its weight, so a larger weight means that input moves the forecast more.',
    whySelected: 'Simple, fast and easy to interpret; shows how far a linear relationship can go before adding complexity.',
    limitations: 'Cannot capture non-linear effects or interactions between inputs. Strongly related inputs can make individual weights unstable.',
  },
  {
    id: 'random-forest',
    name: 'Random Forest Regression',
    short: 'Random Forest',
    kind: 'machine-learning',
    runsIn: 'backend',
    principle: 'Trains many decision trees on random subsets of the training data and averages their predictions.',
    plainExplanation:
      'Many small decision trees each answer a series of yes/no questions about the inputs (for example "is it warmer than 21 °C?"). Their answers are averaged into one forecast.',
    whySelected: 'Captures non-linear relationships and interactions between indoor and outdoor variables.',
    limitations: 'Cannot predict values outside the range seen during training; less transparent than linear regression.',
  },
  {
    id: 'gradient-boosting',
    name: 'Gradient Boosting Regression',
    short: 'Gradient Boosting',
    kind: 'machine-learning',
    runsIn: 'backend',
    principle: 'Builds decision trees one after another; each new tree corrects the remaining errors of the previous ones.',
    plainExplanation:
      'The model starts with a rough guess and adds small decision trees step by step, each one fixing part of the mistake left by the earlier steps.',
    whySelected: 'Sequential error correction can model complex patterns; tests whether more model complexity adds benefit.',
    limitations: 'Cannot predict values outside the training range; sensitive to hyperparameters; less transparent than linear regression.',
  },
]

export const MODEL_BY_ID: Record<ModelId, ModelInfo> = Object.fromEntries(MODELS.map((m) => [m.id, m])) as Record<ModelId, ModelInfo>

export const DEMO_FORMULA = {
  name: 'Demo formula (not machine learning)',
  formula: 'predicted = current + 0.6 × (change over the last hour) + 0.12 × (outdoor − indoor)',
  explanation:
    'A fixed, hand-written formula used only so the interface can be demonstrated without a trained model. It was not learned from data and has no measured accuracy.',
}

// ---------------------------------------------------------------- inputs

/** The values a user (or a sensor + weather service) can supply for one forecast. */
export interface ForecastInputs {
  indoorTempC: number | null
  indoorHumidityPct: number | null
  outdoorTempC: number | null
  outdoorHumidityPct: number | null
  windSpeedMs: number | null
  /** indoor temperature now minus one hour ago (°C); used by configs C/D and the demo formula */
  recentChangeC: number | null
  /** local clock hour, 0–24 (fractional); used by configs C/D */
  hourOfDay: number | null
}

export type InputKey = keyof ForecastInputs

export interface FeatureDef {
  key: InputKey
  /** column name in the UCI Appliances Energy Prediction dataset */
  datasetColumn: string
  label: string
  unit: string
  /** values outside these limits are rejected as invalid */
  validMin: number
  validMax: number
  step: number
  /** observed range in the TRAINING split (first 70 %, Jan–Apr 2016) of energydata_complete.csv; replaced by
   *  featureRanges from the backend results file when it is loaded */
  trainMin: number
  trainMax: number
}

export const FEATURES: Record<InputKey, FeatureDef> = {
  indoorTempC: { key: 'indoorTempC', datasetColumn: 'T2', label: 'Indoor (living room) temperature', unit: '°C', validMin: 5, validMax: 45, step: 0.1, trainMin: 16.1, trainMax: 24.6 },
  indoorHumidityPct: { key: 'indoorHumidityPct', datasetColumn: 'RH_2', label: 'Indoor relative humidity', unit: '%', validMin: 5, validMax: 100, step: 1, trainMin: 30.16, trainMax: 50.36 },
  outdoorTempC: { key: 'outdoorTempC', datasetColumn: 'T_out', label: 'Outdoor temperature', unit: '°C', validMin: -20, validMax: 50, step: 0.1, trainMin: -5, trainMax: 19.7 },
  outdoorHumidityPct: { key: 'outdoorHumidityPct', datasetColumn: 'RH_out', label: 'Outdoor relative humidity', unit: '%', validMin: 5, validMax: 100, step: 1, trainMin: 44, trainMax: 100 },
  windSpeedMs: { key: 'windSpeedMs', datasetColumn: 'Windspeed', label: 'Wind speed', unit: 'm/s', validMin: 0, validMax: 40, step: 0.1, trainMin: 0, trainMax: 14 },
  recentChangeC: { key: 'recentChangeC', datasetColumn: 'dT_1h', label: 'Indoor change over the last hour', unit: '°C', validMin: -10, validMax: 10, step: 0.1, trainMin: -1.81, trainMax: 3.56 },
  hourOfDay: { key: 'hourOfDay', datasetColumn: 'hour_sin/cos', label: 'Time of day (hour)', unit: 'h', validMin: 0, validMax: 23.99, step: 0.5, trainMin: 0, trainMax: 23.99 },
}

/** Training-split ranges keyed by dataset column, as written to model_results.json (featureRanges). */
export type FeatureRanges = Record<string, { min: number; max: number }>

export interface FeatureConfig {
  id: FeatureConfigId
  label: string
  short: string
  description: string
  inputs: InputKey[]
  /** extra columns derived on the backend (shown for transparency) */
  derived: string[]
}

export const FEATURE_CONFIGS: Record<FeatureConfigId, FeatureConfig> = {
  indoor: {
    id: 'indoor',
    label: 'Config A — Indoor only',
    short: 'Indoor only',
    description: 'Living room temperature and humidity at time t.',
    inputs: ['indoorTempC', 'indoorHumidityPct'],
    derived: [],
  },
  'indoor-outdoor': {
    id: 'indoor-outdoor',
    label: 'Config B — Indoor + outdoor weather',
    short: 'Indoor + outdoor',
    description: 'Config A plus outdoor temperature, humidity, wind speed and dew point at time t.',
    inputs: ['indoorTempC', 'indoorHumidityPct', 'outdoorTempC', 'outdoorHumidityPct', 'windSpeedMs'],
    derived: ['Tdewpoint (calculated from outdoor temperature and humidity with the Magnus formula)'],
  },
  'indoor-trend': {
    id: 'indoor-trend',
    label: 'Config C — Indoor + recent trend',
    short: 'Indoor + trend',
    description: 'Config A plus how much the room changed over the last hour and the time of day. Needs one hour of sensor history, no weather service.',
    inputs: ['indoorTempC', 'indoorHumidityPct', 'recentChangeC', 'hourOfDay'],
    derived: ['dT_1h = T2(t) − T2(t − 60 min)', 'hour_sin, hour_cos (time of day on a 24-hour circle)'],
  },
  full: {
    id: 'full',
    label: 'Config D — All inputs',
    short: 'All inputs',
    description: 'Config B plus the last-hour change and the time of day.',
    inputs: ['indoorTempC', 'indoorHumidityPct', 'outdoorTempC', 'outdoorHumidityPct', 'windSpeedMs', 'recentChangeC', 'hourOfDay'],
    derived: ['Tdewpoint (Magnus formula)', 'dT_1h = T2(t) − T2(t − 60 min)', 'hour_sin, hour_cos'],
  },
}

/** Dataset columns each configuration feeds to the model (mirrors backend/aircasa_ml.py). */
export const CONFIG_COLUMNS: Record<FeatureConfigId, string[]> = {
  indoor: ['T2', 'RH_2'],
  'indoor-outdoor': ['T2', 'RH_2', 'T_out', 'RH_out', 'Windspeed', 'Tdewpoint'],
  'indoor-trend': ['T2', 'RH_2', 'dT_1h', 'hour_sin', 'hour_cos'],
  full: ['T2', 'RH_2', 'T_out', 'RH_out', 'Windspeed', 'Tdewpoint', 'dT_1h', 'hour_sin', 'hour_cos'],
}

/** Plain-language names for dataset columns, for non-technical readers. */
export const COLUMN_LABEL: Record<string, string> = {
  T2: 'Indoor temperature now',
  RH_2: 'Indoor humidity',
  T_out: 'Outdoor temperature',
  RH_out: 'Outdoor humidity',
  Windspeed: 'Wind speed',
  Tdewpoint: 'Outdoor dew point',
  dT_1h: 'Change over the last hour',
  hour_sin: 'Time of day (sine)',
  hour_cos: 'Time of day (cosine)',
}

export const CONFIG_LETTER: Record<FeatureConfigId, string> = { indoor: 'A', 'indoor-outdoor': 'B', 'indoor-trend': 'C', full: 'D' }

/** Inputs a method actually needs. Persistence only uses the current indoor temperature. */
export function requiredInputs(method: ForecastMethod, config: FeatureConfigId): InputKey[] {
  if (method === 'persistence') return ['indoorTempC']
  if (method === 'demo-formula') return ['indoorTempC', 'outdoorTempC', 'recentChangeC']
  return FEATURE_CONFIGS[config].inputs
}

export interface InputIssue {
  key: InputKey
  level: 'error' | 'warning'
  message: string
}

/** Validates inputs: missing or impossible values are errors; values outside the training range are warnings. */
export function validateInputs(inputs: ForecastInputs, method: ForecastMethod, config: FeatureConfigId, ranges?: FeatureRanges | null): InputIssue[] {
  const issues: InputIssue[] = []
  for (const key of requiredInputs(method, config)) {
    const f = FEATURES[key]
    const v = inputs[key]
    if (v == null || !Number.isFinite(v)) {
      issues.push({ key, level: 'error', message: `${f.label} is required for this method.` })
      continue
    }
    if (v < f.validMin || v > f.validMax) {
      issues.push({ key, level: 'error', message: `${f.label} must be between ${f.validMin} and ${f.validMax} ${f.unit}.` })
      continue
    }
    const lo = round2(ranges?.[f.datasetColumn]?.min ?? f.trainMin)
    const hi = round2(ranges?.[f.datasetColumn]?.max ?? f.trainMax)
    if (method !== 'persistence' && method !== 'demo-formula' && (v < lo || v > hi)) {
      issues.push({
        key,
        level: 'warning',
        message: `${f.label} (${v} ${f.unit}) is outside the training data range (${lo}–${hi} ${f.unit}). The model is extrapolating, so the forecast is less reliable.`,
      })
    }
  }
  return issues
}

/** Dew point in °C from temperature and relative humidity (Magnus formula). Same formula as the backend. */
export function dewPointC(tempC: number, rhPct: number): number {
  const a = 17.62
  const b = 243.12
  const g = Math.log(Math.max(rhPct, 1) / 100) + (a * tempC) / (b + tempC)
  return (b * g) / (a - g)
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}

/** Fractional local hour of a timestamp, e.g. 14.5 for 14:30. */
export function hourOf(ms: number): number {
  const d = new Date(ms)
  return Math.round((d.getHours() + d.getMinutes() / 60) * 100) / 100
}
