# AirCasa model results

Generated 2026-12-02T11:26:59.346677+00:00 by `backend/train_models.py` (pipeline v2, scikit-learn 1.9.1).

- Dataset: UCI Appliances Energy Prediction (energydata_complete.csv); 19,723 forecast pairs.
- Target: T2 (living room temperature) at t + 60 min.
- Chronological split: train 13,806 (2016-01-11 → 2016-04-16), validation 2,958 (2016-04-16 → 2016-05-07), test 2,959 (2016-05-07 → 2016-05-27).
- Selected on validation MAE: **gradient-boosting / full**.

| Model | Config | Val MAE | Val RMSE | Test MAE | Test RMSE | Test MAE vs persistence |
|---|---|---|---|---|---|---|
| persistence | — | 0.407 | 0.689 | 0.360 | 0.619 | — |
| linear-regression | indoor | 0.370 | 0.680 | 0.317 | 0.622 | +11.9 % |
| random-forest | indoor | 0.383 | 0.693 | 0.353 | 0.640 | +2.0 % |
| gradient-boosting | indoor | 0.372 | 0.688 | 0.364 | 0.647 | -1.1 % |
| linear-regression | indoor-outdoor | 0.382 | 0.684 | 0.328 | 0.630 | +8.8 % |
| random-forest | indoor-outdoor | 0.392 | 0.680 | 0.357 | 0.625 | +0.9 % |
| gradient-boosting | indoor-outdoor | 0.369 | 0.677 | 0.428 | 0.691 | -18.9 % |
| linear-regression | indoor-trend | 0.236 | 0.516 | 0.277 | 0.524 | +23.0 % |
| random-forest | indoor-trend | 0.215 | 0.425 | 0.239 | 0.456 | +33.6 % |
| gradient-boosting | indoor-trend | 0.216 | 0.440 | 0.286 | 0.494 | +20.5 % |
| linear-regression | full | 0.246 | 0.521 | 0.284 | 0.529 | +21.0 % |
| random-forest | full | 0.213 | 0.427 | 0.243 | 0.459 | +32.5 % |
| gradient-boosting | full | 0.210 | 0.426 | 0.264 | 0.462 | +26.6 % |

Persistence validation MAE: 0.407 °C. Errors in °C. Positive % = lower error than persistence.

## Ablation: absolute target (pipeline v1 formulation)

| Model | Config | Val MAE | Test MAE | Test RMSE |
|---|---|---|---|---|
| random-forest | indoor | 0.439 | 0.732 | 1.273 |
| gradient-boosting | indoor | 0.428 | 0.747 | 1.281 |
| random-forest | indoor-outdoor | 0.437 | 0.788 | 1.292 |
| gradient-boosting | indoor-outdoor | 0.425 | 0.782 | 1.307 |

## Test rows outside the training temperature range

776 of 2,959 test rows have T2 above the training maximum (24.60 °C).

| Model | Config | MAE in range | MAE above range |
|---|---|---|---|
| persistence | — | 0.341 | 0.413 |
| linear-regression | indoor | 0.312 | 0.330 |
| random-forest | indoor | 0.343 | 0.381 |
| gradient-boosting | indoor | 0.362 | 0.370 |
| linear-regression | indoor-outdoor | 0.313 | 0.371 |
| random-forest | indoor-outdoor | 0.363 | 0.339 |
| gradient-boosting | indoor-outdoor | 0.453 | 0.357 |
| linear-regression | indoor-trend | 0.279 | 0.271 |
| random-forest | indoor-trend | 0.234 | 0.253 |
| gradient-boosting | indoor-trend | 0.270 | 0.331 |
| linear-regression | full | 0.279 | 0.298 |
| random-forest | full | 0.228 | 0.284 |
| gradient-boosting | full | 0.259 | 0.279 |
