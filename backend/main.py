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
import math
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

WIB = timezone(timedelta(hours=7))
app = FastAPI(title="AirCasa API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MODEL = None  # legacy room-forecast model for /api/v1/predict (not used by the ML workbench)

# ----------------------------------------------------------------------------- trained ML models
MODELS_DIR = Path(os.environ.get("AIRCASA_MODELS_DIR", Path(__file__).parent / "models"))
ML_MODELS = ("linear-regression", "random-forest", "gradient-boosting")
FEATURE_CONFIGS = ("indoor", "indoor-outdoor")
_cache: dict[str, Any] = {}


def load_ml_model(name: str, config: str):
    key = f"{name}__{config}"
    if key not in _cache:
        path = MODELS_DIR / f"{key}.joblib"
        if not path.exists():
            return None
        import joblib  # imported lazily so the server starts without scikit-learn installed
        _cache[key] = joblib.load(path)
    return _cache[key]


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


class MlPredictRequest(BaseModel):
    model: Literal["persistence", "linear-regression", "random-forest", "gradient-boosting"]
    feature_config: Literal["indoor", "indoor-outdoor"] = "indoor-outdoor"
    inputs: MlInputs


def dew_point_c(temp_c: float, rh_pct: float) -> float:
    a, b = 17.62, 243.12
    g = math.log(max(rh_pct, 1e-3) / 100.0) + a * temp_c / (b + temp_c)
    return b * g / (a - g)


def build_feature_values(x: MlInputs) -> dict[str, Optional[float]]:
    values: dict[str, Optional[float]] = {
        "T2": x.indoor_temp_c,
        "RH_2": x.indoor_humidity_pct,
        "T_out": x.outdoor_temp_c,
        "RH_out": x.outdoor_humidity_pct,
        "Windspeed": x.wind_speed_ms,
        "Tdewpoint": None,
    }
    if x.outdoor_temp_c is not None and x.outdoor_humidity_pct is not None:
        values["Tdewpoint"] = dew_point_c(x.outdoor_temp_c, x.outdoor_humidity_pct)
    return values


@app.get("/api/v1/ml/models")
def ml_models():
    trained = set(available_ml_models())
    return [{"model": "persistence", "feature_config": c, "trained": True} for c in FEATURE_CONFIGS] + [
        {"model": m, "feature_config": c, "trained": f"{m}__{c}" in trained} for m in ML_MODELS for c in FEATURE_CONFIGS
    ]


@app.post("/api/v1/ml/predict")
def ml_predict(req: MlPredictRequest):
    x = req.inputs
    if req.model == "persistence":
        return {"predicted_temp_c": x.indoor_temp_c, "model_version": "baseline", "horizon_minutes": 60}

    bundle = load_ml_model(req.model, req.feature_config)
    if bundle is None:
        raise HTTPException(status_code=503, detail=f"{req.model} ({req.feature_config}) is not trained. Run train_models.py.")

    values = build_feature_values(x)
    missing = [f for f in bundle["features"] if values.get(f) is None]
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing inputs for this configuration: {', '.join(missing)}")

    import pandas as pd

    row = pd.DataFrame([{f: values[f] for f in bundle["features"]}])
    pred = float(bundle["pipeline"].predict(row)[0])
    return {
        "predicted_temp_c": round(pred, 3),
        "model_version": f"{req.model}__{req.feature_config} (trained {str(bundle.get('trained_at', 'unknown'))[:10]})",
        "horizon_minutes": 60,
    }


@app.get("/api/v1/ml/results")
def ml_results():
    path = MODELS_DIR / "model_results.json"
    if not path.exists():
        raise HTTPException(status_code=404, detail="No experiment results yet. Run train_models.py.")
    return json.loads(path.read_text())
