"""
AirCasa — train and evaluate the 60-minute indoor temperature forecasting models.

Dataset : UCI "Appliances Energy Prediction" (energydata_complete.csv), 10-minute resolution.
Target  : living-room temperature T2 at t + 60 minutes (T2 shifted by -6 rows).
Models  : Persistence (baseline), Linear Regression, Random Forest, Gradient Boosting.
Configs : A "indoor"         -> T2, RH_2
          B "indoor-outdoor" -> T2, RH_2, T_out, RH_out, Windspeed, Tdewpoint
               (Tdewpoint is re-derived from T_out and RH_out with the Magnus formula, the same way
                the app derives it from the user's inputs, so training and inference match.)
Split   : chronological train / validation / test (no shuffling), ratios set below.

Outputs (in --out, default ./models):
    <model>__<config>.joblib   trained scikit-learn pipelines (Persistence needs no file)
    model_results.json         metrics, permutation importance, test predictions (read by the app)

Usage:
    pip install -r requirements.txt
    python train_models.py --csv ../data/energydata_complete.csv

Report the split ratios, hyperparameters and random seed you actually used in your paper.
Nothing in this script is tuned on the test set: hyperparameters are fixed below and the test
set is evaluated exactly once at the end.
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

# ----------------------------------------------------------------------------- settings
HORIZON_STEPS = 6            # 6 x 10 min = 60 min
TRAIN_RATIO = 0.70
VALIDATION_RATIO = 0.15      # test = the remaining 0.15
RANDOM_STATE = 42
PERMUTATION_REPEATS = 10
MAX_CHART_POINTS = 600       # test-set points exported for the actual-vs-predicted chart

FEATURE_CONFIGS: dict[str, list[str]] = {
    "indoor": ["T2", "RH_2"],
    "indoor-outdoor": ["T2", "RH_2", "T_out", "RH_out", "Windspeed", "Tdewpoint"],
}


def make_models() -> dict[str, Pipeline]:
    """Fixed hyperparameters (no search). Change them here and report what you used."""
    return {
        "linear-regression": Pipeline([("scale", StandardScaler()), ("model", LinearRegression())]),
        "random-forest": Pipeline([
            ("model", RandomForestRegressor(n_estimators=300, min_samples_leaf=5, n_jobs=-1, random_state=RANDOM_STATE)),
        ]),
        "gradient-boosting": Pipeline([
            ("model", GradientBoostingRegressor(n_estimators=300, learning_rate=0.05, max_depth=3, random_state=RANDOM_STATE)),
        ]),
    }


# ----------------------------------------------------------------------------- data
def dew_point_c(temp_c: pd.Series, rh_pct: pd.Series) -> pd.Series:
    a, b = 17.62, 243.12
    gamma = np.log(np.clip(rh_pct, 1e-3, 100) / 100.0) + a * temp_c / (b + temp_c)
    return b * gamma / (a - gamma)


def load_dataset(csv_path: Path) -> pd.DataFrame:
    df = pd.read_csv(csv_path, parse_dates=["date"]).sort_values("date").reset_index(drop=True)
    df["Tdewpoint"] = dew_point_c(df["T_out"], df["RH_out"])
    df["target"] = df["T2"].shift(-HORIZON_STEPS)
    # keep only pairs whose target is exactly 60 minutes later (guards against gaps in the series)
    gap = df["date"].shift(-HORIZON_STEPS) - df["date"]
    df = df[gap == pd.Timedelta(minutes=10 * HORIZON_STEPS)].dropna(subset=["target"]).reset_index(drop=True)
    return df


def chronological_split(df: pd.DataFrame):
    n = len(df)
    i_train = int(n * TRAIN_RATIO)
    i_val = int(n * (TRAIN_RATIO + VALIDATION_RATIO))
    return df.iloc[:i_train], df.iloc[i_train:i_val], df.iloc[i_val:]


def metrics(y_true, y_pred) -> dict:
    return {
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "rmse": float(np.sqrt(mean_squared_error(y_true, y_pred))),
        "n": int(len(y_true)),
    }


def period(part: pd.DataFrame) -> list[str]:
    return [part["date"].iloc[0].isoformat(), part["date"].iloc[-1].isoformat()]


def residual_bins(residuals: np.ndarray, bins: int = 30) -> list[dict]:
    counts, edges = np.histogram(residuals, bins=bins)
    return [{"from": float(edges[i]), "to": float(edges[i + 1]), "count": int(c)} for i, c in enumerate(counts)]


def chart_points(test: pd.DataFrame, pred: np.ndarray) -> list[dict]:
    step = max(1, -(-len(test) // MAX_CHART_POINTS))  # ceiling division
    idx = np.arange(0, len(test), step)
    target_time = test["date"].iloc[idx] + pd.Timedelta(minutes=10 * HORIZON_STEPS)
    return [
        {"t": t.isoformat(), "actual": float(a), "predicted": float(p)}
        for t, a, p in zip(target_time, test["target"].to_numpy()[idx], pred[idx])
    ]


# ----------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--csv", type=Path, default=Path("../data/energydata_complete.csv"))
    ap.add_argument("--out", type=Path, default=Path("models"))
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    df = load_dataset(args.csv)
    train, val, test = chronological_split(df)
    print(f"pairs: {len(df):,}  train {len(train):,} | validation {len(val):,} | test {len(test):,}")

    rows, importance, predictions = [], [], []
    for config, features in FEATURE_CONFIGS.items():
        # Persistence baseline: T2(t+60) = T2(t). Identical for both configurations.
        for split_name, part in (("validation", val), ("test", test)):
            rows.append({"model": "persistence", "config": config, "split": split_name, **metrics(part["target"], part["T2"])})
        p_test = test["T2"].to_numpy()
        predictions.append({
            "model": "persistence", "config": config,
            "points": chart_points(test, p_test),
            "residualBins": residual_bins(p_test - test["target"].to_numpy()),
        })

        for name, pipe in make_models().items():
            print(f"training {name:<18} config {config}")
            pipe.fit(train[features], train["target"])
            joblib.dump({"pipeline": pipe, "features": features, "trained_at": datetime.now(timezone.utc).isoformat()},
                        args.out / f"{name}__{config}.joblib", compress=3)

            for split_name, part in (("validation", val), ("test", test)):
                rows.append({"model": name, "config": config, "split": split_name,
                             **metrics(part["target"], pipe.predict(part[features]))})

            # Permutation importance on the VALIDATION set: mean increase in MAE when a feature is shuffled.
            pi = permutation_importance(pipe, val[features], val["target"], scoring="neg_mean_absolute_error",
                                        n_repeats=PERMUTATION_REPEATS, random_state=RANDOM_STATE, n_jobs=-1)
            for f, m, s in zip(features, pi.importances_mean, pi.importances_std):
                importance.append({"model": name, "config": config, "feature": f,
                                   "importanceMean": float(m), "importanceStd": float(s)})

            p_test = pipe.predict(test[features])
            predictions.append({
                "model": name, "config": config,
                "points": chart_points(test, p_test),
                "residualBins": residual_bins(p_test - test["target"].to_numpy()),
            })

    # Model selection uses the validation set only.
    val_rows = [r for r in rows if r["split"] == "validation"]
    best = min(val_rows, key=lambda r: r["mae"])

    results = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "dataset": "UCI Appliances Energy Prediction (energydata_complete.csv)",
        "target": "T2 (living room temperature) at t + 60 min",
        "horizonMinutes": HORIZON_STEPS * 10,
        "split": {
            "train": TRAIN_RATIO, "validation": VALIDATION_RATIO, "test": round(1 - TRAIN_RATIO - VALIDATION_RATIO, 4),
            "rows": {"train": len(train), "validation": len(val), "test": len(test)},
            "periods": {"train": period(train), "validation": period(val), "test": period(test)},
        },
        "features": FEATURE_CONFIGS,
        "metrics": rows,
        "importance": importance,
        "predictions": predictions,
        "selected": {"model": best["model"], "config": best["config"], "criterion": "lowest validation MAE"},
    }
    (args.out / "model_results.json").write_text(json.dumps(results, indent=1))
    print(f"\nSaved models and results to {args.out.resolve()}")
    print("Selected (lowest validation MAE):", best["model"], best["config"])


if __name__ == "__main__":
    main()
