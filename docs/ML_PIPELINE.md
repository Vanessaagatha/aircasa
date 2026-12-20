# AirCasa ML pipeline (v2)

Code: `backend/aircasa_ml.py` (shared feature engineering, also used by the API) and `backend/train_models.py` (training and
evaluation). Latest recorded results: [`MODEL_RESULTS.md`](MODEL_RESULTS.md). Figures: [`figures/`](figures).

## Task
Predict the **living-room temperature (T2) 60 minutes ahead** from values available at time *t*.

## Dataset
UCI *Appliances Energy Prediction* (Candanedo et al., 2017), `data/energydata_complete.csv`. It records one low-energy house in Stambruges,
Belgium, every 10 minutes from 11 Jan to 27 May 2016, with weather from Chièvres airport.

| Check | Result (computed by the training script) |
|---|---|
| Rows × columns | 19,735 × 29 |
| Missing values | 0 |
| Duplicate rows / timestamps | 0 / 0 |
| Irregular time steps | 0 (every step is exactly 10 min) |
| Forecast pairs used | 19,723 (rows with both a value 60 min later and a value 60 min earlier) |

`rv1` and `rv2` are random noise columns that the dataset authors added, and they are identical to each other. They are not used.

## Target
`target = T2.shift(-6)`, the living-room temperature six 10-minute steps later. Each pair is kept only if the target timestamp is exactly
60 minutes later. A test checks this against the raw CSV.

**Change formulation.** The three ML models learn `target − T2(t)`, the 60-minute change, and the forecast is `T2(t) + predicted change`
(`DeltaRegressor`). The reason is that the training period (Jan–Apr) never goes above **24.6 °C**, while **776 of 2,959** test rows (May) do.
Tree ensembles cannot output a value they never saw in training. Pipeline v1 trained on the absolute temperature, and there Random Forest and
Gradient Boosting were about twice as bad as persistence on the test set (MAE 0.73–0.79 °C vs 0.36 °C). The script still reports that
ablation. Linear regression gives identical results under both formulations because T2 is one of its inputs.

## Features (all known at time *t*)

| Config | Columns | Needs |
|---|---|---|
| A `indoor` | `T2`, `RH_2` | One room sensor |
| B `indoor-outdoor` | A + `T_out`, `RH_out`, `Windspeed`, `Tdewpoint` | + weather service |
| C `indoor-trend` | A + `dT_1h`, `hour_sin`, `hour_cos` | + one hour of the room's own history, clock |
| D `full` | B + `dT_1h`, `hour_sin`, `hour_cos` | all of the above |

- `Tdewpoint` is re-derived from `T_out` and `RH_out` with the Magnus formula (a = 17.62, b = 243.12 °C). The API derives it the same way.
- `dT_1h = T2(t) − T2(t − 60 min)`. Only past values are used, and a test checks this against the raw CSV.
- `hour_sin`, `hour_cos` encode the clock hour on a circle, so 23:50 and 00:10 count as close together.
- Other rooms' sensors (T1, T3…T9) are not used, because a household using AirCasa would not have them.
- Training and the API share the same feature code (`aircasa_ml.add_features` / `feature_row`). A test feeds a real dataset row through the
  API and checks that the result is identical to calling the model directly.

## Split
Chronological, with no shuffling: **70 % train / 15 % validation / 15 % test** (13,806 / 2,958 / 2,959 pairs).

| Split | Period |
|---|---|
| Train | 2016-01-11 → 2016-04-16 |
| Validation | 2016-04-16 → 2016-05-07 |
| Test | 2016-05-07 → 2016-05-27 |

Every configuration is evaluated on exactly the same rows. Model selection uses validation MAE only, and each model is scored on the test set
once. `random_state = 42` throughout. Re-running the script reproduces every reported metric. The largest difference measured between two
runs was 6 × 10⁻¹⁷ °C, caused by floating-point summation order in parallel Random Forest.

## Methods (fixed hyperparameters, no search)

| Method | Settings |
|---|---|
| Persistence baseline | `T2(t+60) = T2(t)` |
| Linear Regression | StandardScaler + ordinary least squares |
| Random Forest | 300 trees, `min_samples_leaf=5` |
| Gradient Boosting | 300 stages, learning rate 0.05, depth 3 |

## Metrics and diagnostics
- MAE and RMSE (°C) on the validation and test sets, with *n*.
- Bias (mean residual) and the 90th-percentile absolute error.
- Test MAE split into rows inside vs above the training temperature range.
- Ablation: Random Forest and Gradient Boosting trained on the absolute target (configs A, B).
- Actual-vs-predicted series and residual histograms for every model × config.
- Permutation importance on the **validation** set (`n_repeats=10`, MAE scoring). It measures how much a model relies on an input overall. It is
  not a per-prediction explanation and not a causal effect.

## Results (run of 2026-12-02, scikit-learn 1.9.1)
Full table: [`MODEL_RESULTS.md`](MODEL_RESULTS.md). The **selected model** (lowest validation MAE) is **Gradient Boosting, Config D**:

| | Validation MAE | Test MAE | Test RMSE |
|---|---|---|---|
| Persistence baseline | 0.407 | 0.360 | 0.619 |
| Gradient Boosting, D (selected) | 0.210 | 0.264 | 0.462 |
| Random Forest, C (lowest test MAE, not selected) | 0.215 | 0.239 | 0.456 |

The selected model has **27 % lower test MAE than persistence**. Takeaways:
1. The room's own recent trend and the time of day (C, D) improve accuracy far more than outdoor weather (B).
2. With only the current reading (A, B), the ML models barely beat persistence, and Gradient Boosting on B is worse than persistence on test
   (0.428 °C).
3. All models overshoot some sharp warm-up peaks (see `figures/actual_vs_predicted.png`).

## How results reach the app
1. `python backend/train_models.py` writes `backend/models/*.joblib`, `model_results.json` and `model_results.md`.
2. `uvicorn main:app` serves them at `/api/v1/ml/predict` and `/api/v1/ml/results`. Models are reloaded automatically when the files change.
3. In the app, open **Settings → Data sources** and turn on **Use trained models from the backend**. This works in demo mode, and the API data
   mode turns it on automatically. Without it, every model result is shown as a labelled placeholder.

Nothing in the frontend contains or estimates model accuracy.

## Demo formula (not ML)
`T̂ = T + 0.6·ΔT_last hour + 0.12·(T_out − T)` is offered only as a labelled demonstration. It is not trained, has no evaluation, and must not
be reported as a result.

## Known limitations
- One house in Belgium, heated, January–May. Jakarta homes (28–32 °C, 60–80 % RH, 30 °C+ outdoors) are **outside the training range** for
  almost every input. The API returns extrapolation warnings and the app displays them. These accuracy numbers do **not** transfer to
  Indonesian homes without local data.
- The test period is only about three weeks (one season). There is no cross-validation over multiple folds, and no confidence intervals.
- Single horizon (60 min). No inputs for windows, fans, AC, occupancy or solar gain, so the What-If Simulator cannot show their effect through
  the model.
- Config C/D need the reading from one hour ago. A new sensor needs one hour of history before these configs can be used.
