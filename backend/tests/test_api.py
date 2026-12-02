"""API tests. Run from backend/: python -m pytest -q  (needs trained models in backend/models for the ML tests)."""
import math
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import main  # noqa: E402

client = TestClient(main.app)
TRAINED = (main.MODELS_DIR / "model_results.json").exists()
needs_models = pytest.mark.skipif(not TRAINED, reason="run train_models.py first")

FULL_INPUTS = {"indoor_temp_c": 22.0, "indoor_humidity_pct": 40, "outdoor_temp_c": 12, "outdoor_humidity_pct": 70,
               "wind_speed_ms": 3, "recent_change_c": 0.3, "hour_of_day": 14.5}


def test_health():
    r = client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_persistence_needs_no_model():
    r = client.post("/api/v1/ml/predict", json={"model": "persistence", "inputs": {"indoor_temp_c": 27.3}})
    assert r.status_code == 200 and r.json()["predicted_temp_c"] == 27.3


@pytest.mark.parametrize("bad", [{"indoor_temp_c": 80}, {"indoor_temp_c": 22, "indoor_humidity_pct": 140}, {"indoor_temp_c": "hot"},
                                 {"indoor_temp_c": 22, "hour_of_day": 24}, {}])
def test_invalid_inputs_rejected(bad):
    r = client.post("/api/v1/ml/predict", json={"model": "random-forest", "feature_config": "indoor", "inputs": bad})
    assert r.status_code == 422


def test_unknown_model_and_config_rejected():
    assert client.post("/api/v1/ml/predict", json={"model": "lstm", "inputs": FULL_INPUTS}).status_code == 422
    assert client.post("/api/v1/ml/predict", json={"model": "random-forest", "feature_config": "x", "inputs": FULL_INPUTS}).status_code == 422


def test_missing_model_returns_503(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "MODELS_DIR", tmp_path)
    r = client.post("/api/v1/ml/predict", json={"model": "random-forest", "feature_config": "indoor", "inputs": FULL_INPUTS})
    assert r.status_code == 503
    assert client.get("/api/v1/ml/results").status_code == 404
    assert all(not m["trained"] for m in client.get("/api/v1/ml/models").json() if m["model"] != "persistence")


def test_corrupt_model_returns_503(tmp_path, monkeypatch):
    (tmp_path / "random-forest__indoor.joblib").write_bytes(b"not a model")
    monkeypatch.setattr(main, "MODELS_DIR", tmp_path)
    r = client.post("/api/v1/ml/predict", json={"model": "random-forest", "feature_config": "indoor", "inputs": FULL_INPUTS})
    assert r.status_code == 503 and "Re-run" in r.json()["detail"]


@needs_models
def test_models_listed_and_trained():
    rows = client.get("/api/v1/ml/models").json()
    assert len(rows) == 16 and all(r["trained"] for r in rows)


@needs_models
@pytest.mark.parametrize("model", main.ML_MODELS)
@pytest.mark.parametrize("config", main.FEATURE_CONFIGS)
def test_every_trained_model_predicts(model, config):
    r = client.post("/api/v1/ml/predict", json={"model": model, "feature_config": config, "inputs": FULL_INPUTS})
    assert r.status_code == 200, r.text
    body = r.json()
    assert math.isfinite(body["predicted_temp_c"]) and abs(body["predicted_temp_c"] - 22.0) < 3
    assert set(body["features_used"]) == set(main.TRAINED_FEATURE_CONFIGS[config])


@needs_models
def test_missing_trend_input_is_422():
    inputs = {k: v for k, v in FULL_INPUTS.items() if k != "recent_change_c"}
    r = client.post("/api/v1/ml/predict", json={"model": "random-forest", "feature_config": "indoor-trend", "inputs": inputs})
    assert r.status_code == 422 and "recent_change_c" in r.json()["detail"]


@needs_models
def test_hot_room_is_not_clamped_to_training_range():
    """Regression test: absolute-target trees returned ~24 °C for any hot room. The change target must not."""
    inputs = {**FULL_INPUTS, "indoor_temp_c": 30.0, "outdoor_temp_c": 32, "recent_change_c": 0.2}
    for model in main.ML_MODELS:
        r = client.post("/api/v1/ml/predict", json={"model": model, "feature_config": "full", "inputs": inputs})
        body = r.json()
        assert abs(body["predicted_temp_c"] - 30.0) < 2, (model, body)
        assert body["warnings"], "inputs outside the training range must produce a warning"


@needs_models
def test_inference_matches_training_features():
    """The API must reproduce the model's prediction on a real dataset row (train/serve parity)."""
    import pandas as pd
    from train_models import load_dataset
    df, _ = load_dataset(Path(__file__).resolve().parents[2] / "data" / "energydata_complete.csv")
    row = df.iloc[5000]
    bundle = main.load_ml_model("gradient-boosting", "full")
    expected = float(bundle["pipeline"].predict(pd.DataFrame([row[bundle["features"]]]))[0])
    inputs = {"indoor_temp_c": row.T2, "indoor_humidity_pct": row.RH_2, "outdoor_temp_c": row.T_out,
              "outdoor_humidity_pct": row.RH_out, "wind_speed_ms": row.Windspeed, "recent_change_c": row.dT_1h,
              "hour_of_day": row.date.hour + row.date.minute / 60}
    got = client.post("/api/v1/ml/predict", json={"model": "gradient-boosting", "feature_config": "full", "inputs": inputs}).json()
    assert got["predicted_temp_c"] == pytest.approx(expected, abs=1e-3)


@needs_models
def test_results_shape():
    r = client.get("/api/v1/ml/results").json()
    for key in ("metrics", "importance", "predictions", "selected", "featureRanges", "split", "ablation"):
        assert key in r
    assert r["split"]["rows"]["train"] > r["split"]["rows"]["test"] > 0
    assert len([m for m in r["metrics"] if m["split"] == "test"]) == 16


@needs_models
@pytest.mark.parametrize("model", main.ML_MODELS)
def test_prediction_is_current_plus_predicted_change(model):
    """The served forecast must equal T2(t) + the inner estimator's predicted 60-minute change (delta formulation)."""
    import pandas as pd
    bundle = main.load_ml_model(model, "full")
    r = client.post("/api/v1/ml/predict", json={"model": model, "feature_config": "full", "inputs": FULL_INPUTS}).json()
    row = pd.DataFrame([r["features_used"]])[bundle["features"]]
    change = float(bundle["pipeline"].estimator_.predict(row)[0])
    assert r["predicted_temp_c"] == pytest.approx(FULL_INPUTS["indoor_temp_c"] + change, abs=1e-3)


def test_backend_unreachable_models_dir_gives_clear_errors(tmp_path, monkeypatch):
    """No models at all: every ML model is 503 with an actionable message, persistence still works."""
    monkeypatch.setattr(main, "MODELS_DIR", tmp_path / "missing")
    for model in main.ML_MODELS:
        r = client.post("/api/v1/ml/predict", json={"model": model, "feature_config": "full", "inputs": FULL_INPUTS})
        assert r.status_code == 503 and "train_models.py" in r.json()["detail"]
    assert client.post("/api/v1/ml/predict", json={"model": "persistence", "inputs": FULL_INPUTS}).status_code == 200
    assert client.get("/api/v1/health").json()["ml_models_trained"] == 0
