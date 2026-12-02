"""
Shared feature engineering and model wrapper for AirCasa.

Imported by BOTH train_models.py (training) and main.py (inference) so the features a model sees in
production are computed by exactly the same code as during training. joblib files reference
`aircasa_ml.DeltaRegressor`, so this module must stay importable next to main.py.
"""
from __future__ import annotations

import math
from typing import Optional

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, RegressorMixin, clone

HORIZON_STEPS = 6   # 6 x 10 min = 60 min ahead
LAG_STEPS = 6       # "change over the last hour" = T2(t) - T2(t - 60 min)
STEP_MINUTES = 10

# Every feature below is available at prediction time t: the current reading, the reading one hour ago,
# the clock, and the current outdoor weather. No future values and no other rooms' sensors.
FEATURE_CONFIGS: dict[str, list[str]] = {
    # A: what one room sensor provides right now
    "indoor": ["T2", "RH_2"],
    # B: A + current outdoor weather
    "indoor-outdoor": ["T2", "RH_2", "T_out", "RH_out", "Windspeed", "Tdewpoint"],
    # C: A + the room's own recent trend + time of day (needs one hour of sensor history)
    "indoor-trend": ["T2", "RH_2", "dT_1h", "hour_sin", "hour_cos"],
    # D: C + current outdoor weather
    "full": ["T2", "RH_2", "T_out", "RH_out", "Windspeed", "Tdewpoint", "dT_1h", "hour_sin", "hour_cos"],
}

# Magnus formula constants (Alduchov & Eskridge); the frontend uses the same ones.
_MAGNUS_A, _MAGNUS_B = 17.62, 243.12


def dew_point_c(temp_c, rh_pct):
    """Dew point in °C. Works on floats and on pandas/numpy arrays."""
    rh = np.clip(rh_pct, 1e-3, 100) / 100.0
    gamma = np.log(rh) + _MAGNUS_A * temp_c / (_MAGNUS_B + temp_c)
    return _MAGNUS_B * gamma / (_MAGNUS_A - gamma)


def hour_encoding(hour) -> tuple:
    """Cyclical encoding so 23:50 and 00:00 are close."""
    angle = 2 * np.pi * np.asarray(hour, dtype=float) / 24.0
    return np.sin(angle), np.cos(angle)


def add_features(df: pd.DataFrame) -> pd.DataFrame:
    """Add derived features to the raw UCI frame (sorted by date, 10-minute steps)."""
    df = df.copy()
    # Re-derived from T_out and RH_out so inference (which only receives those two) matches training.
    df["Tdewpoint"] = dew_point_c(df["T_out"], df["RH_out"])
    lag_gap = df["date"] - df["date"].shift(LAG_STEPS)
    df["dT_1h"] = (df["T2"] - df["T2"].shift(LAG_STEPS)).where(lag_gap == pd.Timedelta(minutes=STEP_MINUTES * LAG_STEPS))
    hour = df["date"].dt.hour + df["date"].dt.minute / 60.0
    df["hour_sin"], df["hour_cos"] = hour_encoding(hour)
    return df


def feature_row(
    indoor_temp_c: float,
    indoor_humidity_pct: Optional[float],
    outdoor_temp_c: Optional[float],
    outdoor_humidity_pct: Optional[float],
    wind_speed_ms: Optional[float],
    recent_change_c: Optional[float],
    hour_of_day: Optional[float],
) -> dict[str, Optional[float]]:
    """Feature values for one inference request; None where an input was not supplied."""
    values: dict[str, Optional[float]] = {
        "T2": indoor_temp_c,
        "RH_2": indoor_humidity_pct,
        "T_out": outdoor_temp_c,
        "RH_out": outdoor_humidity_pct,
        "Windspeed": wind_speed_ms,
        "Tdewpoint": None,
        "dT_1h": recent_change_c,
        "hour_sin": None,
        "hour_cos": None,
    }
    if outdoor_temp_c is not None and outdoor_humidity_pct is not None:
        values["Tdewpoint"] = float(dew_point_c(outdoor_temp_c, outdoor_humidity_pct))
    if hour_of_day is not None:
        s, c = hour_encoding(hour_of_day)
        values["hour_sin"], values["hour_cos"] = float(s), float(c)
    return values


class DeltaRegressor(RegressorMixin, BaseEstimator):
    """
    Learns the 60-minute CHANGE in temperature, T2(t+60) - T2(t), and returns the absolute forecast
    T2(t) + predicted change.

    Why: tree ensembles cannot predict outside the target range they were trained on. The training period
    (January-April) never exceeds 24.6 °C while the May test period reaches 29.9 °C, so an absolute-target
    forest saturates. The hourly change is far more stable across seasons. For linear regression the two
    formulations are mathematically equivalent (T2 is a feature), so its results do not change.
    """

    def __init__(self, estimator=None, base_column: str = "T2"):
        self.estimator = estimator
        self.base_column = base_column

    def fit(self, X: pd.DataFrame, y):
        base = X[self.base_column].to_numpy(dtype=float)
        self.estimator_ = clone(self.estimator).fit(X, np.asarray(y, dtype=float) - base)
        self.feature_names_in_ = np.asarray(X.columns)
        return self

    def predict(self, X: pd.DataFrame):
        return X[self.base_column].to_numpy(dtype=float) + self.estimator_.predict(X)


def is_finite(v: Optional[float]) -> bool:
    return v is not None and math.isfinite(v)
