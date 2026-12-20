"""Data pipeline tests: chronological split, no leakage, correct horizon. Run from backend/: python -m pytest -q"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from aircasa_ml import FEATURE_CONFIGS, DeltaRegressor  # noqa: E402
from train_models import chronological_split, load_dataset  # noqa: E402

CSV = Path(__file__).resolve().parents[2] / "data" / "energydata_complete.csv"


@pytest.fixture(scope="module")
def data():
    return load_dataset(CSV)


def test_data_quality(data):
    _, q = data
    assert q["missingValues"] == 0 and q["duplicateRows"] == 0 and q["duplicateTimestamps"] == 0 and q["irregularSteps"] == 0


def test_target_is_t2_exactly_60_minutes_later(data):
    df, _ = data
    raw = pd.read_csv(CSV, parse_dates=["date"]).set_index("date")["T2"]
    sample = df.sample(200, random_state=0)
    assert np.allclose(sample["target"].to_numpy(), raw.loc[sample["date"] + pd.Timedelta(minutes=60)].to_numpy())


def test_trend_feature_uses_only_the_past(data):
    df, _ = data
    raw = pd.read_csv(CSV, parse_dates=["date"]).set_index("date")["T2"]
    sample = df.sample(200, random_state=1)
    past = raw.loc[sample["date"] - pd.Timedelta(minutes=60)].to_numpy()
    assert np.allclose(sample["dT_1h"].to_numpy(), sample["T2"].to_numpy() - past)


def test_split_is_chronological_70_15_15(data):
    df, _ = data
    tr, va, te = chronological_split(df)
    assert tr["date"].max() < va["date"].min() and va["date"].max() < te["date"].min()
    assert len(tr) + len(va) + len(te) == len(df)
    assert abs(len(tr) / len(df) - 0.70) < 0.001 and abs(len(va) / len(df) - 0.15) < 0.001


def test_no_future_columns_in_features():
    allowed = {"T2", "RH_2", "T_out", "RH_out", "Windspeed", "Tdewpoint", "dT_1h", "hour_sin", "hour_cos"}
    assert all(set(f) <= allowed for f in FEATURE_CONFIGS.values())


def test_delta_regressor_extrapolates_beyond_training_range():
    from sklearn.ensemble import RandomForestRegressor
    X = pd.DataFrame({"T2": np.linspace(16, 24, 200), "RH_2": 40.0})
    y = X["T2"] + 0.1
    m = DeltaRegressor(RandomForestRegressor(n_estimators=10, random_state=0)).fit(X, y)
    assert m.predict(pd.DataFrame({"T2": [30.0], "RH_2": [40.0]}))[0] == pytest.approx(30.1, abs=0.05)
