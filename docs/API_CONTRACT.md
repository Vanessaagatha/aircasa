# AirCasa API contract (FastAPI)

The frontend switches to these endpoints when **Settings → Data source → FastAPI** is selected.
All requests go to `{baseUrl}` (default `http://localhost:8000`). Responses are JSON in `snake_case`;
`src/services/mappers.ts` converts them to the app's TypeScript types. Unknown or missing fields become `null`
and are displayed as "—".

The server must allow CORS from the frontend origin (e.g. `http://localhost:5173`).

Errors: return a non-2xx status with `{"detail": "message"}`. A **503** from `/api/v1/ml/predict` is shown as
"Model unavailable" rather than a generic error.

> **Room forecasts use `/api/v1/ml/*`.** Since 0.4.1 the Overview and Recommendations pages forecast with `POST /api/v1/ml/predict` and
> `GET /api/v1/ml/results` (see the machine learning section below). The room-based `POST /api/v1/predict` below is a **legacy contract**
> that the app no longer calls; `backend/main.py` keeps it as a 503 placeholder.

---

## `GET /api/v1/health`

```json
{ "status": "ok", "model_loaded": true, "model_version": "lstm-2026-11-01" }
```

## `GET /api/v1/weather/current`

```json
{
  "timestamp": "2026-10-21T12:50:00+07:00",
  "location_name": "Tebet, Jakarta",
  "temperature_c": 31.6,
  "humidity_pct": 69,
  "condition": "partly-cloudy",
  "rain_probability_pct": 35,
  "wind_speed_ms": 2.1,
  "wind_direction_deg": 240,
  "pm25": 41,
  "pm25_source": "Regional monitor network",
  "source_label": "BMKG forecast"
}
```

`condition` ∈ `clear | partly-cloudy | cloudy | haze | light-rain | rain | thunderstorm`.
`rain_probability_pct` is the probability within the next 3 hours.
`pm25` is a **regional outdoor estimate** in µg/m³.

## `GET /api/v1/weather/outlook?hours=12`

```json
[ { "timestamp": "2026-10-21T13:00:00+07:00", "temperature_c": 32.0, "rain_probability_pct": 25, "condition": "cloudy" } ]
```

## `GET /api/v1/rooms/{room_id}/readings/latest`

```json
{
  "room_id": "room_master",
  "timestamp": "2026-10-21T12:50:00+07:00",
  "temperature_c": 30.2,
  "humidity_pct": 66,
  "sensor_id": "esp32-01",
  "status": "ok"
}
```

`status` ∈ `ok | stale | missing`. Use `missing` with null values when no recent reading exists.

## `GET /api/v1/rooms/{room_id}/history?hours=72&step_minutes=60`

```json
[
  {
    "timestamp": "2026-10-18T13:00:00+07:00",
    "indoor_temp_c": 29.8,
    "indoor_humidity_pct": 67,
    "outdoor_temp_c": 31.2,
    "outdoor_humidity_pct": 70,
    "pm25": 38
  }
]
```

Return rows oldest first. Use `null` for gaps; charts show them as breaks.

## `POST /api/v1/predict` (legacy, not called by the app)

Request:

```json
{ "room": { "...": "full Room object, see ROOM_SCHEMA.md" }, "horizon_minutes": 60 }
```

Response:

```json
{
  "status": "ok",
  "generated_at": "2026-10-21T12:50:00+07:00",
  "target_time": "2026-10-21T13:50:00+07:00",
  "horizon_minutes": 60,
  "current_temp_c": 30.2,
  "predicted_temp_c": 30.8,
  "interval_low_c": 30.1,
  "interval_high_c": 31.5,
  "model_name": "Gradient boosting regressor",
  "model_version": "gbr-2026-11-01",
  "is_demo": false,
  "inputs": {
    "indoor_temp_c": 30.2,
    "indoor_humidity_pct": 66,
    "outdoor_temp_c": 31.6,
    "outdoor_humidity_pct": 69,
    "pm25": 41,
    "hour_of_day": 12,
    "window_area_m2": 2.43,
    "orientation": "W"
  },
  "message": null
}
```

`status` ∈ `ok | model-unavailable | insufficient-data`. When not `ok`, set `predicted_temp_c` to `null`
and explain in `message`. Interval fields are optional; leave them `null` rather than inventing a range.

## `GET /api/v1/rooms/{room_id}/forecasts?hours=24`

Past forecasts paired with the observation at the target time, oldest first:

```json
[
  {
    "issued_at": "2026-10-21T11:00:00+07:00",
    "target_time": "2026-10-21T12:00:00+07:00",
    "predicted_temp_c": 29.5,
    "observed_temp_c": 29.6,
    "is_demo": false
  }
]
```

---

## Machine learning endpoints (AI Forecast and AI Model Analytics)

These are served by `backend/main.py` from the files written by `backend/train_models.py`.

### `POST /api/v1/ml/predict`

Request (snake_case). Inputs are validated on the server: indoor temperature 5–45 °C, humidity 5–100 %, outdoor temperature −20–50 °C,
wind 0–40 m/s, `recent_change_c` −10–10 °C, `hour_of_day` 0 to <24.

```json
{
  "model": "gradient-boosting",
  "feature_config": "full",
  "inputs": {
    "indoor_temp_c": 29.5,
    "indoor_humidity_pct": 68,
    "outdoor_temp_c": 31,
    "outdoor_humidity_pct": 70,
    "wind_speed_ms": 2,
    "recent_change_c": 0.4,
    "hour_of_day": 14
  }
}
```

`model` ∈ `persistence | linear-regression | random-forest | gradient-boosting`.
`feature_config` ∈ `indoor` (A) `| indoor-outdoor` (B) `| indoor-trend` (C) `| full` (D); the default is `indoor-outdoor`.
Only the inputs the chosen configuration needs are required: A needs indoor temperature + humidity, B adds outdoor temperature, humidity and
wind, C adds `recent_change_c` (indoor temperature now minus one hour ago) and `hour_of_day` (local time), and D needs all of them.

Response (this example was produced by a real request to the trained model):

```json
{
  "predicted_temp_c": 29.625,
  "model_version": "gradient-boosting__full (trained 2026-12-02)",
  "horizon_minutes": 60,
  "features_used": { "T2": 29.5, "RH_2": 68.0, "T_out": 31.0, "RH_out": 70.0, "Windspeed": 2.0, "Tdewpoint": 24.8832, "dT_1h": 0.4, "hour_sin": -0.5, "hour_cos": -0.866 },
  "warnings": ["T2 = 29.50 is outside the training range 16.10 to 24.60; the model is extrapolating.", "..."]
}
```

`warnings` lists every input outside the range seen in the **training split**. The app shows these warnings next to the forecast.

| Status | When | App behaviour |
|---|---|---|
| 200 | Forecast produced | Shows the forecast |
| 422 | Input missing for the configuration, out of range, wrong type, unknown model or config | Shows the message |
| 503 | Model file missing, corrupt, or incompatible (e.g. different scikit-learn version) | "not available — run train_models.py" |
| 500 | Model returned a non-numeric value | Error state |

### `GET /api/v1/ml/results`

Returns `models/model_results.json` exactly as the training script wrote it (**camelCase**; matches `ModelResults` in
`src/services/mlService.ts`):

- `pipelineVersion`, `generatedAt`, `dataset`, `target`, `targetTransform`, `horizonMinutes`, `randomState`, `environment` (library versions)
- `dataQuality` (`rows`, `columns`, `missingValues`, `duplicateRows`, `duplicateTimestamps`, `irregularSteps`, `pairs`)
- `split` (ratios, `rows`, `periods`), `features` (columns per config), `featureRanges` (training-split min/max per column), `hyperparameters`
- `metrics[]`: `model`, `config`, `split`, `mae`, `rmse`, `bias`, `p90AbsError`, `n`
- `ablation[]`: the same fields, for the absolute-target formulation
- `extrapolation`: `trainMaxT2`, `testRowsAboveTrainMax`, `byModel[]` (`maeInRange`, `maeAboveRange`)
- `importance[]`: `model`, `config`, `feature`, `importanceMean`, `importanceStd`
- `predictions[]`: `model`, `config`, `points[]` of `{t, actual, predicted}`, `residualBins[]`
- `selected`: `{model, config, criterion: "lowest validation MAE"}`

The new fields are optional in the frontend types, so a v1 results file still loads. **404** means the training script has not been run, and
the app shows labelled placeholders.

### `GET /api/v1/ml/models`

Lists each model × configuration (16 rows), whether a trained file exists, and the dataset columns it uses.

### CORS

By default the server allows `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173` and `http://127.0.0.1:4173`. To allow
other origins, set a comma-separated list:

```bash
AIRCASA_CORS_ORIGINS="https://<user>.github.io,http://localhost:5173" uvicorn main:app --port 8000
```
