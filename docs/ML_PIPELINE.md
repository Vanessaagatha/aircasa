# AirCasa ML pipeline

## Task
Predict the **living-room temperature (T2) 60 minutes ahead** from conditions available at time *t*.

- Dataset: UCI *Appliances Energy Prediction* (`energydata_complete.csv`), 19,735 rows, 10-minute resolution, 11 Jan – 27 May 2016.
- Target: `T2.shift(-6)`. Only pairs whose target is exactly 60 minutes later are kept (19,729 pairs).

## Feature configurations

| Config | Features | Why |
|---|---|---|
| A — Indoor only | `T2`, `RH_2` | What a single room sensor provides |
| B — Indoor + outdoor | `T2`, `RH_2`, `T_out`, `RH_out`, `Windspeed`, `Tdewpoint` | Adds weather-service values |

`Tdewpoint` is re-derived from `T_out` and `RH_out` with the Magnus formula (a = 17.62, b = 243.12 °C), so the backend can compute it from the
same inputs the user gives the app.

Inputs are limited to values AirCasa can obtain at time *t*. Other rooms' sensors (T1, T3…T9) are not used because a household would not have them.

## Split
Chronological, no shuffling: **70 % train / 15 % validation / 15 % test** by default (`TRAIN_RATIO`, `VALIDATION_RATIO` in
`train_models.py`). Model selection uses validation MAE only; the test set is evaluated once.

## Methods

| Method | Where it runs | Settings |
|---|---|---|
| Persistence baseline | Browser (and evaluated in the script) | `T2(t+60) = T2(t)` |
| Linear Regression | Backend | StandardScaler + OLS |
| Random Forest | Backend | 300 trees, `min_samples_leaf=5`, `random_state=42` |
| Gradient Boosting | Backend | 300 stages, learning rate 0.05, depth 3, `random_state=42` |

Hyperparameters are fixed (no search). If you tune them, tune on the validation set only and report the search.

## Metrics
MAE and RMSE in °C on validation and test sets, with *n*. The app also shows the improvement over persistence on validation MAE.

## Explainability
Permutation importance on the **validation** set (`n_repeats=10`, scoring = MAE): the average increase in MAE when one feature is shuffled.
It describes how much a trained model relies on a feature overall. It is not a per-prediction attribution and not causal.

Pearson correlations on the Analytics page are descriptive EDA and are labelled as such; they are never used as importance.

## How results reach the app
1. `python backend/train_models.py --csv …` writes `backend/models/*.joblib` and `backend/models/model_results.json`.
2. `uvicorn main:app` serves them at `/api/v1/ml/predict` and `/api/v1/ml/results`.
3. With the data source set to FastAPI, the app loads them. Without them every model result is a labelled placeholder.

Nothing in the frontend contains or estimates model accuracy.

## Demo formula (not ML)
`T̂ = T + 0.6·ΔT_last hour + 0.12·(T_out − T)` is offered only as a labelled demonstration in demo mode and the What-If simulator. It is not
trained, has no evaluation and must not be reported as a result.

## Known limitations
- One house in Belgium, heated, January–May. Indonesian homes are outside most of the training range for outdoor temperature and humidity; the
  app flags such inputs as extrapolation.
- Single horizon (60 min). No window, fan, occupancy or solar inputs.
