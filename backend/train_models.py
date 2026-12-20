"""
AirCasa — train and evaluate the 60-minute indoor temperature forecasting models.

Dataset : UCI "Appliances Energy Prediction" (energydata_complete.csv), 10-minute resolution.
Target  : living-room temperature T2 at t + 60 minutes (T2 shifted by -6 rows).
Models  : Persistence (baseline), Linear Regression, Random Forest, Gradient Boosting.
          The three ML models learn the 60-minute CHANGE T2(t+60) - T2(t) and add it back to T2(t)
          (see aircasa_ml.DeltaRegressor for why). An ablation with the original absolute target is
          also reported.
Configs : A "indoor"          -> T2, RH_2
          B "indoor-outdoor"  -> A + T_out, RH_out, Windspeed, Tdewpoint
          C "indoor-trend"    -> A + dT_1h (T2 change over the last hour) + time of day (sin/cos)
          D "full"            -> B + dT_1h + time of day
          Every feature is known at time t. Tdewpoint is re-derived from T_out and RH_out.
Split   : chronological train / validation / test (no shuffling). All configurations are evaluated on the
          SAME rows (rows without a full hour of history are dropped once, for everyone).

Outputs (in --out, default ./models):
    <model>__<config>.joblib   trained pipelines (Persistence needs no file)
    model_results.json         metrics, permutation importance, test predictions (read by the app)
    model_results.md           human-readable summary of the same numbers

Usage:
    pip install -r requirements.txt
    python train_models.py --csv ../data/energydata_complete.csv

Nothing here is tuned on the test set: hyperparameters are fixed, the model is selected on validation MAE,
and the test set is predicted once per model at the end.
"""
from __future__ import annotations

import argparse
import json
import platform
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from aircasa_ml import FEATURE_CONFIGS, HORIZON_STEPS, STEP_MINUTES, DeltaRegressor, add_features

# ----------------------------------------------------------------------------- settings
TRAIN_RATIO = 0.70
VALIDATION_RATIO = 0.15      # test = the remaining 0.15
RANDOM_STATE = 42
PERMUTATION_REPEATS = 10
MAX_CHART_POINTS = 600       # test-set points exported for the actual-vs-predicted chart
PIPELINE_VERSION = 2         # 1 = absolute target, configs A/B only; 2 = change target, configs A-D
ABLATION_CONFIGS = ("indoor", "indoor-outdoor")


def base_estimators() -> dict:
    """Fixed hyperparameters (no search). Change them here and report what you used."""
    return {
        "linear-regression": Pipeline([("scale", StandardScaler()), ("model", LinearRegression())]),
        "random-forest": RandomForestRegressor(n_estimators=300, min_samples_leaf=5, n_jobs=-1, random_state=RANDOM_STATE),
        "gradient-boosting": GradientBoostingRegressor(n_estimators=300, learning_rate=0.05, max_depth=3, random_state=RANDOM_STATE),
    }


def make_models() -> dict:
    return {name: DeltaRegressor(est) for name, est in base_estimators().items()}


# ----------------------------------------------------------------------------- data
def load_dataset(csv_path: Path) -> tuple[pd.DataFrame, dict]:
    raw = pd.read_csv(csv_path, parse_dates=["date"]).sort_values("date").reset_index(drop=True)
    quality = {
        "rows": int(len(raw)),
        "columns": int(raw.shape[1]),
        "missingValues": int(raw.isna().sum().sum()),
        "duplicateRows": int(raw.duplicated().sum()),
        "duplicateTimestamps": int(raw["date"].duplicated().sum()),
        "irregularSteps": int((raw["date"].diff().dropna() != pd.Timedelta(minutes=STEP_MINUTES)).sum()),
    }
    df = add_features(raw)
    df["target"] = df["T2"].shift(-HORIZON_STEPS)
    # keep only pairs whose target is exactly 60 minutes later (guards against gaps in the series)
    gap = df["date"].shift(-HORIZON_STEPS) - df["date"]
    df = df[gap == pd.Timedelta(minutes=STEP_MINUTES * HORIZON_STEPS)]
    # one common sample for every configuration: needs the target AND one hour of history
    df = df.dropna(subset=["target", "dT_1h"]).reset_index(drop=True)
    quality["pairs"] = int(len(df))
    return df, quality


def chronological_split(df: pd.DataFrame):
    n = len(df)
    i_train = int(n * TRAIN_RATIO)
    i_val = int(n * (TRAIN_RATIO + VALIDATION_RATIO))
    return df.iloc[:i_train], df.iloc[i_train:i_val], df.iloc[i_val:]


def metrics(y_true, y_pred) -> dict:
    y_true, y_pred = np.asarray(y_true, dtype=float), np.asarray(y_pred, dtype=float)
    err = y_pred - y_true
    return {
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "rmse": float(np.sqrt(mean_squared_error(y_true, y_pred))),
        "bias": float(err.mean()),                       # mean residual, predicted − actual
        "p90AbsError": float(np.quantile(np.abs(err), 0.9)),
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
    target_time = test["date"].iloc[idx] + pd.Timedelta(minutes=STEP_MINUTES * HORIZON_STEPS)
    return [
        {"t": t.isoformat(), "actual": float(a), "predicted": float(p)}
        for t, a, p in zip(target_time, test["target"].to_numpy()[idx], pred[idx])
    ]


def feature_ranges(train: pd.DataFrame) -> dict:
    cols = sorted({c for f in FEATURE_CONFIGS.values() for c in f})
    return {c: {"min": float(train[c].min()), "max": float(train[c].max())} for c in cols}


def write_markdown(results: dict, path: Path) -> None:
    test = {(r["model"], r["config"]): r for r in results["metrics"] if r["split"] == "test"}
    val = {(r["model"], r["config"]): r for r in results["metrics"] if r["split"] == "validation"}
    pers_val = val[("persistence", "indoor")]["mae"]
    pers_test = test[("persistence", "indoor")]["mae"]
    s = results["split"]
    lines = [
        "# AirCasa model results",
        "",
        f"Generated {results['generatedAt']} by `backend/train_models.py` (pipeline v{PIPELINE_VERSION}, scikit-learn {sklearn.__version__}).",
        "",
        f"- Dataset: {results['dataset']}; {results['dataQuality']['pairs']:,} forecast pairs.",
        f"- Target: {results['target']}.",
        f"- Chronological split: train {s['rows']['train']:,} ({s['periods']['train'][0][:10]} → {s['periods']['train'][1][:10]}), "
        f"validation {s['rows']['validation']:,} ({s['periods']['validation'][0][:10]} → {s['periods']['validation'][1][:10]}), "
        f"test {s['rows']['test']:,} ({s['periods']['test'][0][:10]} → {s['periods']['test'][1][:10]}).",
        f"- Selected on validation MAE: **{results['selected']['model']} / {results['selected']['config']}**.",
        "",
        "| Model | Config | Val MAE | Val RMSE | Test MAE | Test RMSE | Test MAE vs persistence |",
        "|---|---|---|---|---|---|---|",
    ]
    for (m, c), t in test.items():
        if m == "persistence" and c != "indoor":
            continue
        v = val[(m, c)]
        cfg = "—" if m == "persistence" else c
        gain = "—" if m == "persistence" else f"{(1 - t['mae'] / pers_test) * 100:+.1f} %"
        lines.append(f"| {m} | {cfg} | {v['mae']:.3f} | {v['rmse']:.3f} | {t['mae']:.3f} | {t['rmse']:.3f} | {gain} |")
    lines += ["", f"Persistence validation MAE: {pers_val:.3f} °C. Errors in °C. Positive % = lower error than persistence.", ""]
    lines += ["## Ablation: absolute target (pipeline v1 formulation)", "", "| Model | Config | Val MAE | Test MAE | Test RMSE |", "|---|---|---|---|---|"]
    ab = {}
    for r in results["ablation"]:
        ab.setdefault((r["model"], r["config"]), {})[r["split"]] = r
    for (m, c), d in ab.items():
        lines.append(f"| {m} | {c} | {d['validation']['mae']:.3f} | {d['test']['mae']:.3f} | {d['test']['rmse']:.3f} |")
    e = results["extrapolation"]
    lines += [
        "",
        "## Test rows outside the training temperature range",
        "",
        f"{e['testRowsAboveTrainMax']:,} of {s['rows']['test']:,} test rows have T2 above the training maximum ({e['trainMaxT2']:.2f} °C).",
        "",
        "| Model | Config | MAE in range | MAE above range |",
        "|---|---|---|---|",
    ]
    for r in e["byModel"]:
        lines.append(f"| {r['model']} | {r['config']} | {r['maeInRange']:.3f} | {r['maeAboveRange']:.3f} |")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


# ----------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--csv", type=Path, default=Path(__file__).parent.parent / "data" / "energydata_complete.csv")
    ap.add_argument("--out", type=Path, default=Path(__file__).parent / "models")
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    df, quality = load_dataset(args.csv)
    train, val, test = chronological_split(df)
    print(f"pairs: {len(df):,}  train {len(train):,} | validation {len(val):,} | test {len(test):,}")
    y_test = test["target"].to_numpy()
    train_max_t2 = float(train["T2"].max())
    above = test["T2"].to_numpy() > train_max_t2

    rows, importance, predictions, ablation, extrap = [], [], [], [], []
    trained_at = datetime.now(timezone.utc).isoformat()

    def record_extrapolation(model: str, config: str, pred: np.ndarray) -> None:
        err = np.abs(pred - y_test)
        extrap.append({"model": model, "config": config,
                       "maeInRange": float(err[~above].mean()), "maeAboveRange": float(err[above].mean()) if above.any() else None})

    for config, features in FEATURE_CONFIGS.items():
        # Persistence baseline: T2(t+60) = T2(t). Identical for every configuration (kept per config for the app).
        for split_name, part in (("validation", val), ("test", test)):
            rows.append({"model": "persistence", "config": config, "split": split_name, **metrics(part["target"], part["T2"])})
        p_test = test["T2"].to_numpy()
        predictions.append({"model": "persistence", "config": config, "points": chart_points(test, p_test),
                            "residualBins": residual_bins(p_test - y_test)})
        if config == "indoor":
            record_extrapolation("persistence", "—", p_test)

        for name, model in make_models().items():
            print(f"training {name:<18} config {config}")
            model.fit(train[features], train["target"])
            joblib.dump({"pipeline": model, "features": features, "target": "delta", "pipeline_version": PIPELINE_VERSION,
                         "trained_at": trained_at, "sklearn_version": sklearn.__version__},
                        args.out / f"{name}__{config}.joblib", compress=3)

            for split_name, part in (("validation", val), ("test", test)):
                rows.append({"model": name, "config": config, "split": split_name,
                             **metrics(part["target"], model.predict(part[features]))})

            # Permutation importance on the VALIDATION set: mean increase in MAE when a feature is shuffled.
            pi = permutation_importance(model, val[features], val["target"], scoring="neg_mean_absolute_error",
                                        n_repeats=PERMUTATION_REPEATS, random_state=RANDOM_STATE, n_jobs=-1)
            for f, m, s in zip(features, pi.importances_mean, pi.importances_std):
                importance.append({"model": name, "config": config, "feature": f,
                                   "importanceMean": float(m), "importanceStd": float(s)})

            p_test = model.predict(test[features])
            predictions.append({"model": name, "config": config, "points": chart_points(test, p_test),
                                "residualBins": residual_bins(p_test - y_test)})
            record_extrapolation(name, config, p_test)

        # Ablation: same estimators, original absolute target (pipeline v1). Not saved, not served.
        if config in ABLATION_CONFIGS:
            for name, est in base_estimators().items():
                if name == "linear-regression":
                    continue  # mathematically identical under both targets because T2 is a feature
                est.fit(train[features], train["target"])
                for split_name, part in (("validation", val), ("test", test)):
                    ablation.append({"model": name, "config": config, "split": split_name, "target": "absolute",
                                     **metrics(part["target"], est.predict(part[features]))})

    # Model selection uses the validation set only.
    val_rows = [r for r in rows if r["split"] == "validation" and r["model"] != "persistence"]
    best = min(val_rows, key=lambda r: r["mae"])

    results = {
        "pipelineVersion": PIPELINE_VERSION,
        "generatedAt": trained_at,
        "dataset": "UCI Appliances Energy Prediction (energydata_complete.csv)",
        "target": "T2 (living room temperature) at t + 60 min",
        "targetTransform": "ML models learn the 60-minute change T2(t+60) − T2(t) and add it to T2(t)",
        "horizonMinutes": HORIZON_STEPS * STEP_MINUTES,
        "randomState": RANDOM_STATE,
        "environment": {"python": platform.python_version(), "sklearn": sklearn.__version__,
                        "pandas": pd.__version__, "numpy": np.__version__},
        "dataQuality": quality,
        "split": {
            "train": TRAIN_RATIO, "validation": VALIDATION_RATIO, "test": round(1 - TRAIN_RATIO - VALIDATION_RATIO, 4),
            "rows": {"train": len(train), "validation": len(val), "test": len(test)},
            "periods": {"train": period(train), "validation": period(val), "test": period(test)},
        },
        "features": FEATURE_CONFIGS,
        "featureRanges": feature_ranges(train),
        "hyperparameters": {
            "linear-regression": "StandardScaler + ordinary least squares",
            "random-forest": "300 trees, min_samples_leaf=5, random_state=42",
            "gradient-boosting": "300 stages, learning_rate=0.05, max_depth=3, random_state=42",
        },
        "metrics": rows,
        "ablation": ablation,
        "extrapolation": {"trainMaxT2": train_max_t2, "testRowsAboveTrainMax": int(above.sum()), "byModel": extrap},
        "importance": importance,
        "predictions": predictions,
        "selected": {"model": best["model"], "config": best["config"], "criterion": "lowest validation MAE"},
    }
    (args.out / "model_results.json").write_text(json.dumps(results, indent=1), encoding="utf-8")
    write_markdown(results, args.out / "model_results.md")
    print(f"\nSaved models and results to {args.out.resolve()}")
    print("Selected (lowest validation MAE):", best["model"], best["config"])


if __name__ == "__main__":
    main()
