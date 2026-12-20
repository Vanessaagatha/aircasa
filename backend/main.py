"""
AirCasa FastAPI backend — implements docs/API_CONTRACT.md and docs/ML_PIPELINE.md.

- /api/v1/ml/*  serves the models trained by train_models.py (60-minute T2 forecast).
  Until you run the training script, /ml/predict returns 503 for the ML models and
  /ml/results returns 404, and the app shows labelled placeholders.
- Sensor and weather endpoints are still placeholders: no real sensor or weather integration.
  Connect your own providers there. API keys belong in environment variables on this server,
  never in the frontend.

Run:
    pip install -r requirements.txt
    python train_models.py --csv ../data/energydata_complete.csv     # optional, creates models/
    uvicorn main:app --reload --port 8000
Then in the app: Settings -> Data source -> FastAPI, URL http://localhost:8000, Test connection.
"""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from aircasa_ml import FEATURE_CONFIGS as TRAINED_FEATURE_CONFIGS, feature_row, is_finite

WIB = timezone(timedelta(hours=7))
app = FastAPI(title="AirCasa API", version="0.4.0")

# Frontend origins allowed to call the API. Override with a comma-separated list, e.g.
#   AIRCASA_CORS_ORIGINS="https://<user>.github.io,http://localhost:5173"
DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
CORS_ORIGINS = [o.strip() for o in os.environ.get("AIRCASA_CORS_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

MODEL = None  # legacy room-forecast model for /api/v1/predict (not used by the ML workbench)

# ----------------------------------------------------------------------------- trained ML models
MODELS_DIR = Path(os.environ.get("AIRCASA_MODELS_DIR", Path(__file__).parent / "models"))
ML_MODELS = ("linear-regression", "random-forest", "gradient-boosting")
FEATURE_CONFIGS = tuple(TRAINED_FEATURE_CONFIGS)
_cache: dict[str, Any] = {}


class ModelLoadError(Exception):
    pass


def load_ml_model(name: str, config: str):
    """Returns the saved bundle, None if the file does not exist, or raises ModelLoadError if it is unusable."""
    key = f"{name}__{config}"
    path = MODELS_DIR / f"{key}.joblib"
    if not path.exists():
        _cache.pop(key, None)
        return None
    mtime = path.stat().st_mtime
    cached = _cache.get(key)
    if cached is None or cached[0] != mtime:  # reload after re-training without restarting the server
        try:
            import joblib  # imported lazily so the server starts without scikit-learn installed
            bundle = joblib.load(path)
        except Exception as e:  # corrupt file, missing module, incompatible scikit-learn version
            raise ModelLoadError(f"Could not load {path.name}: {type(e).__name__}. Re-run train_models.py.") from e
        if not isinstance(bundle, dict) or "pipeline" not in bundle or "features" not in bundle:
            raise ModelLoadError(f"{path.name} has an unexpected format. Re-run train_models.py.")
        _cache[key] = (mtime, bundle)
    return _cache[key][1]


def load_results() -> Optional[dict]:
    path = MODELS_DIR / "model_results.json"
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def available_ml_models() -> list[str]:
    return sorted(p.stem for p in MODELS_DIR.glob("*__*.joblib")) if MODELS_DIR.exists() else []


def now() -> datetime:
    return datetime.now(WIB).replace(second=0, microsecond=0)


@app.get("/api/v1/health")
def health():
    trained = available_ml_models()
    return {
        "status": "ok",
        "model_loaded": bool(trained) or MODEL is not None,
        "model_version": "trained:" + ",".join(trained) if trained else None,
        "ml_models_trained": len(trained),
    }


@app.get("/api/v1/weather/current")
def weather_current():
    # TODO: replace with a real weather + air quality provider
    return {
        "timestamp": now().isoformat(),
        "location_name": "Not connected",
        "temperature_c": None,
        "humidity_pct": None,
        "condition": "cloudy",
        "rain_probability_pct": None,
        "wind_speed_ms": None,
        "wind_direction_deg": None,
        "pm25": None,
        "pm25_source": "Not connected",
        "source_label": "AirCasa API (no weather provider connected)",
    }


@app.get("/api/v1/weather/outlook")
def weather_outlook(hours: int = 12):
    return []


@app.get("/api/v1/rooms/{room_id}/readings/latest")
def latest_reading(room_id: str):
    # TODO: read the latest sensor row for this room from your database
    return {"room_id": room_id, "timestamp": now().isoformat(), "temperature_c": None,
            "humidity_pct": None, "sensor_id": None, "status": "missing"}


@app.get("/api/v1/rooms/{room_id}/history")
def history(room_id: str, hours: int = 24, step_minutes: int = 60):
    return []


class PredictRequest(BaseModel):
    room: dict[str, Any]
    horizon_minutes: int = 60


def predict_temperature(features: dict[str, Any]) -> Optional[float]:
    if MODEL is None:
        return None
    # return float(MODEL.predict([...features...])[0])
    return None


@app.post("/api/v1/predict")
def predict(req: PredictRequest):
    if MODEL is None:
        raise HTTPException(status_code=503, detail="No trained model is loaded on the server.")
    raise HTTPException(status_code=501, detail="Wire predict_temperature() to your model.")


@app.get("/api/v1/rooms/{room_id}/forecasts")
def forecasts(room_id: str, hours: int = 24):
    return []


# ----------------------------------------------------------------------------- ML endpoints
class MlInputs(BaseModel):
    """Validated environmental inputs at time t. Ranges reject physically implausible values."""
    indoor_temp_c: float = Field(ge=5, le=45)
    indoor_humidity_pct: Optional[float] = Field(default=None, ge=5, le=100)
    outdoor_temp_c: Optional[float] = Field(default=None, ge=-20, le=50)
    outdoor_humidity_pct: Optional[float] = Field(default=None, ge=5, le=100)
    wind_speed_ms: Optional[float] = Field(default=None, ge=0, le=40)
    # Configs C and D: change of the indoor temperature over the last 60 minutes, and local clock hour (0-24)
    recent_change_c: Optional[float] = Field(default=None, ge=-10, le=10)
    hour_of_day: Optional[float] = Field(default=None, ge=0, lt=24)


ConfigId = Literal["indoor", "indoor-outdoor", "indoor-trend", "full"]


class MlPredictRequest(BaseModel):
    model: Literal["persistence", "linear-regression", "random-forest", "gradient-boosting"]
    feature_config: ConfigId = "indoor-outdoor"
    inputs: MlInputs


INPUT_NAME = {
    "T2": "indoor_temp_c", "RH_2": "indoor_humidity_pct", "T_out": "outdoor_temp_c", "RH_out": "outdoor_humidity_pct",
    "Windspeed": "wind_speed_ms", "Tdewpoint": "outdoor_temp_c + outdoor_humidity_pct", "dT_1h": "recent_change_c",
    "hour_sin": "hour_of_day", "hour_cos": "hour_of_day",
}


def range_warnings(features: list[str], values: dict[str, Optional[float]]) -> list[str]:
    """Inputs outside the TRAINING range: the model is extrapolating there."""
    results = load_results() or {}
    ranges = results.get("featureRanges") or {}
    out = []
    for f in features:
        r, v = ranges.get(f), values.get(f)
        if r is None or v is None or f in ("hour_sin", "hour_cos"):
            continue
        if v < r["min"] or v > r["max"]:
            out.append(f"{f} = {v:.2f} is outside the training range {r['min']:.2f} to {r['max']:.2f}; the model is extrapolating.")
    return out


@app.get("/api/v1/ml/models")
def ml_models():
    trained = set(available_ml_models())
    return [{"model": "persistence", "feature_config": c, "trained": True, "features": ["T2"]} for c in FEATURE_CONFIGS] + [
        {"model": m, "feature_config": c, "trained": f"{m}__{c}" in trained, "features": TRAINED_FEATURE_CONFIGS[c]}
        for m in ML_MODELS for c in FEATURE_CONFIGS
    ]


@app.post("/api/v1/ml/predict")
def ml_predict(req: MlPredictRequest):
    x = req.inputs
    if req.model == "persistence":
        return {"predicted_temp_c": x.indoor_temp_c, "model_version": "baseline", "horizon_minutes": 60,
                "features_used": {"T2": x.indoor_temp_c}, "warnings": []}

    try:
        bundle = load_ml_model(req.model, req.feature_config)
    except ModelLoadError as e:
        raise HTTPException(status_code=503, detail=str(e))
    if bundle is None:
        raise HTTPException(status_code=503, detail=f"{req.model} ({req.feature_config}) is not trained. Run train_models.py.")

    values = feature_row(x.indoor_temp_c, x.indoor_humidity_pct, x.outdoor_temp_c, x.outdoor_humidity_pct,
                         x.wind_speed_ms, x.recent_change_c, x.hour_of_day)
    features: list[str] = list(bundle["features"])
    missing = sorted({INPUT_NAME.get(f, f) for f in features if values.get(f) is None})
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing inputs for this configuration: {', '.join(missing)}")

    import pandas as pd

    row = pd.DataFrame([{f: values[f] for f in features}])
    pred = float(bundle["pipeline"].predict(row)[0])
    if not is_finite(pred):
        raise HTTPException(status_code=500, detail="The model returned a non-numeric prediction.")
    return {
        "predicted_temp_c": round(pred, 3),
        "model_version": f"{req.model}__{req.feature_config} (trained {str(bundle.get('trained_at', 'unknown'))[:10]})",
        "horizon_minutes": 60,
        "features_used": {f: round(float(values[f]), 4) for f in features},  # type: ignore[arg-type]
        "warnings": range_warnings(features, values),
    }


@app.get("/api/v1/ml/results")
def ml_results():
    if not (MODELS_DIR / "model_results.json").exists():
        raise HTTPException(status_code=404, detail="No experiment results yet. Run train_models.py.")
    results = load_results()
    if results is None:
        raise HTTPException(status_code=500, detail="model_results.json could not be read. Re-run train_models.py.")
    return results
