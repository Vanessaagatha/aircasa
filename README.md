# AirCasa

**Understand your space. Predict your environment. Make smarter decisions.**

AirCasa is an AI-based environmental decision support system for homes. It offers:
- a 60-minute indoor temperature forecast that compares a persistence baseline with three trained machine learning models
- transparent rule-based recommendations
- a What-If Simulator
- an interactive 3D room
- household collaboration

PKM-AI 2026 prototype, BINUS University.

> **Prototype status.** By default the app runs on clearly labelled **synthetic demo data**. No real sensor or weather API is connected. The
> machine learning models are **genuinely trained and evaluated** on the public UCI Appliances Energy dataset (one house in Belgium). The app
> only shows them after you run the training script and start the FastAPI backend. Their accuracy has **not** been validated in Indonesian
> homes. Airflow and heat views are **illustrative**, not a validated physical simulation.

---

## Architecture

```
┌─────────────────────────── Browser (React 19 + TypeScript + Vite) ───────────────────────────┐
│ pages → hooks → services ─┬─ demo generators (src/data)       synthetic readings, weather     │
│                           ├─ persistence baseline, demo formula (computed in the browser)     │
│                           ├─ rule-based recommendations (src/features/guidance)               │
│                           └─ apiClient ──HTTP/JSON──┐                                         │
└─────────────────────────────────────────────────────┼─────────────────────────────────────────┘
                                                      ▼
┌──────────────── FastAPI (backend/main.py) ────────────────┐    ┌──── backend/train_models.py ────┐
│ /api/v1/ml/predict   loads models/*.joblib                │◀───│ UCI CSV → features (aircasa_ml) │
│ /api/v1/ml/results   serves models/model_results.json     │    │ chronological 70/15/15 split    │
│ /api/v1/ml/models    lists trained model files            │    │ 3 models × 4 configs + baseline │
│ /api/v1/health, weather/*, rooms/* (placeholders)         │    │ MAE, RMSE, importance, ablation │
└───────────────────────────────────────────────────────────┘    └─────────────────────────────────┘
```

- **Data mode** (Settings → Data sources): *Demo data* (synthetic) or *FastAPI* (everything from the backend; the sensor and weather endpoints
  are still placeholders).
- **Use trained models from the backend** (new in 0.4): keeps demo readings but takes forecasts and evaluation results from the trained models
  on every page: Overview, Recommendations, AI Forecast, What-If and Analytics. This is the recommended setup for presentations.
- **Automatic room forecast** (`services/predictionService.ts`): with trained models on, it collects the room's reading, weather and one hour of
  history, and calls `/api/v1/ml/predict` with the model selected on validation data. If that is not possible, it shows an explicit
  *unavailable* state and never falls back to the demo formula. The Recommendations page receives this forecast as one input to its fixed
  rules and shows it in a separate panel, so ML output and rule-based advice are never mixed up.

---

## Quick start

Requirements: **Node.js 20.19+ or 22.12+** (tested on Node 22) and npm. For the ML backend: **Python 3.10+** (tested on 3.13).

### 1. Frontend only (demo mode)

```bash
npm install
npm run dev
```

Open http://localhost:5173 and choose **Log in**.

| Demo account | Email | Password | Role |
|---|---|---|---|
| Owner | `demo@aircasa.app` | `demo1234` | Owner of “Rumah Tebet” |
| Household member | `sari@aircasa.app` | `demo1234` | Editor |

### 2. Train the models and start the backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python train_models.py                                  # uses ../data/energydata_complete.csv; about 45 s
uvicorn main:app --port 8000
```

`train_models.py` writes `backend/models/` (12 model files, `model_results.json`, `model_results.md`). This folder is git-ignored, so every
machine trains its own models.

### 3. Connect the app to the trained models

In the app, open **Settings → Data sources**. Turn on **Use trained models from the backend** and click *Test connection*. The page should
report “trained models found”.
- **AI Forecast** can now run Linear Regression, Random Forest and Gradient Boosting.
- **AI Model Analytics** shows the real metrics.
- **What-If Simulator** uses the selected model.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run lint` | Run oxlint |
| `python backend/train_models.py` | Train and evaluate all models, write `backend/models/` |
| `cd backend && python -m pytest -q` | Backend and pipeline tests (`pip install -r requirements-dev.txt`) |
| `python scripts/plot_results.py` | Static figures from the results file → `docs/figures/` |
| `python scripts/export_eda_summary.py` | Regenerate dataset statistics → `src/data/edaSummary.ts` |

When hosting the static build, route unknown paths to `index.html` so deep links such as `/app/rooms` work. The GitHub Pages workflow already
does this.

---

## Dataset

[UCI Appliances Energy Prediction](https://archive.ics.uci.edu/dataset/374/appliances+energy+prediction) (Candanedo, Feldheim & Deramaix,
*Energy and Buildings*, 2017), `data/energydata_complete.csv`. It contains 19,735 rows at 10-minute resolution from 11 Jan to 27 May 2016,
recorded in one low-energy house in Stambruges, Belgium. Indoor sensors are in nine rooms, and weather comes from Chièvres airport. The data
has no missing values, duplicate rows or gaps. AirCasa uses the living room (`T2`, `RH_2`) as its target room.

## Machine learning methodology

| Step | What is done |
|---|---|
| Target | `T2` 60 minutes ahead (`shift(-6)`), kept only if exactly 60 min later |
| Formulation | ML models learn the **60-minute change** and add it to the current temperature (fixes tree models’ inability to extrapolate; see below) |
| Features | Config A: indoor T + RH · B: A + outdoor T, RH, wind, dew point · C: A + last-hour change + time of day · D: everything |
| Split | Chronological 70 / 15 / 15 (train Jan 11–Apr 16, validation Apr 16–May 7, test May 7–27), no shuffling, same rows for every config |
| Models | Persistence baseline, Linear Regression, Random Forest (300 trees), Gradient Boosting (300 stages); fixed hyperparameters, `random_state=42` |
| Selection | Lowest **validation** MAE; the test set is scored once at the end |
| Evaluation | MAE, RMSE, bias, P90 error, actual vs predicted, residuals, permutation importance, extrapolation analysis, absolute-target ablation |

Details: [`docs/ML_PIPELINE.md`](docs/ML_PIPELINE.md).

## Model evaluation results

These are actual outputs of `python backend/train_models.py`, run on 2026-12-02 with scikit-learn 1.9.1 and seed 42 (19,723 forecast pairs;
2,958 validation and 2,959 test). Re-running the script reproduces them. All errors are in °C.

| Model | Config | Val MAE | Test MAE | Test RMSE | Test MAE vs persistence |
|---|---|---|---|---|---|
| Persistence baseline | — | 0.407 | 0.360 | 0.619 | — |
| Linear Regression | A · indoor | 0.370 | 0.317 | 0.622 | 11.9 % lower |
| Random Forest | A · indoor | 0.383 | 0.353 | 0.640 | 2.0 % lower |
| Gradient Boosting | A · indoor | 0.372 | 0.364 | 0.647 | 1.1 % higher |
| Linear Regression | B · + weather | 0.382 | 0.328 | 0.630 | 8.8 % lower |
| Random Forest | B · + weather | 0.392 | 0.357 | 0.625 | 0.9 % lower |
| Gradient Boosting | B · + weather | 0.369 | 0.428 | 0.691 | 18.9 % higher |
| Linear Regression | C · + trend | 0.236 | 0.277 | 0.524 | 23.0 % lower |
| Random Forest | C · + trend | 0.215 | **0.239** | 0.456 | 33.6 % lower |
| Gradient Boosting | C · + trend | 0.216 | 0.286 | 0.494 | 20.5 % lower |
| Linear Regression | D · all | 0.246 | 0.284 | 0.529 | 21.0 % lower |
| Random Forest | D · all | 0.213 | 0.243 | 0.459 | 32.5 % lower |
| **Gradient Boosting (selected)** | **D · all** | **0.210** | 0.264 | 0.462 | **26.6 % lower** |

- **Selected model:** Gradient Boosting, Config D (lowest validation MAE). On test it has **26.6 % lower MAE than persistence**. Random Forest C
  has a lower *test* error, but choosing it after seeing the test results would be test-set selection.
- **What helps:** the room’s own last-hour trend and the time of day. Outdoor weather alone adds little, and for Gradient Boosting it makes the
  test error worse.
- **Why the change formulation matters:** in pipeline v1, Random Forest and Gradient Boosting trained on the absolute temperature had test MAE
  **0.73–0.79 °C**, about twice as bad as persistence. The reason is that 776 of 2,959 test rows are warmer than anything in training
  (> 24.6 °C), and trees cannot predict above their training range. Learning the change brings them to 0.35–0.43 °C on configs A/B (ablation
  table in [`docs/MODEL_RESULTS.md`](docs/MODEL_RESULTS.md)).

Figures (generated from the results file): [`docs/figures/`](docs/figures). They show test MAE by configuration, actual vs predicted,
residuals and permutation importance.

## API integration

| Endpoint | Purpose |
|---|---|
| `POST /api/v1/ml/predict` | One 60-minute forecast; validates inputs; returns the features used and extrapolation warnings |
| `GET /api/v1/ml/results` | The full evaluation results file |
| `GET /api/v1/ml/models` | Which model × config files are trained |
| `GET /api/v1/health` | Status and number of trained models |

Errors: 422 = invalid or missing input, 503 = model not trained or not loadable, 404 = no results yet. CORS origins can be set with
`AIRCASA_CORS_ORIGINS`. Full contract: [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

---

## Demo instructions

The full 3–5 minute script, slide outline and talking points are in [`docs/DEMO_DAY.md`](docs/DEMO_DAY.md). Short version:

1. Train the models, start `uvicorn` and `npm run dev`, log in as the owner, and turn on **Use trained models from the backend**.
2. **Overview → AI Forecast → Compare all methods → AI Model Analytics → What-If Simulator → Recommendations.**
3. **Settings → Data sources → Demo scenario** switches between *Typical day*, *Hot spell*, *Rain incoming*, *Poor outdoor air*,
   *Sensor offline* and *Model unavailable* to show each rule and missing-data state.
4. **Collaboration:** log in as the owner in one tab (with *Keep me logged in* unticked) and as Sari in another. Edits and comments sync
   between the tabs.
5. **Theme:** the sun/moon button cycles light, dark and system. **Settings → Privacy & data → Clear all local data** resets the demo.

If the backend is not running, the app still works. The trained-model rows are then clearly marked *not available*, and Analytics shows
labelled placeholders.

---

## Pages

| Route | Page |
|---|---|
| `/` | Landing page with live 3D room, features, how it works, audience, limitations |
| `/login`, `/register` | Authentication with demo accounts and invite codes |
| `/app` | Overview: comfort status, indoor/outdoor metrics, next-60-minute forecast (trained model or labelled demo formula), top recommendation |
| `/app/rooms` | My Room: 3D Environment view (markers, tint, window toggles) and layout editor |
| `/app/prediction` | AI Forecast workbench, compare all methods, “Why this prediction?”, evaluation, forecast log |
| `/app/guidance` | Rule-based recommendations with priority, action, reason, triggering conditions, data used and limitations; the ML forecast they use is shown separately |
| `/app/what-if` | What-If Simulator: original vs modified forecast and recommendations |
| `/app/analytics` | AI Model Analytics: dataset, EDA, features, workflow, results, ablation, error analysis |
| `/app/about` | About AirCasa |
| `/app/environment` | Environmental data: weather, outlook, PM2.5, room sensors |
| `/app/history` | Environmental history charts and CSV export |
| `/app/simulation` | Airflow Lab (illustrative airflow and heat estimates) |
| `/app/household` | Members, invitations, roles, activity |
| `/app/profile`, `/app/settings/:section` | Profile and settings |

## Project structure

```
src/
├── App.tsx                    Routes, providers, auth guards
├── components/                UI primitives, Avatar, ThemeToggle, MetricCard, charts, layout (AppShell, navigation)
├── context/                   Settings (theme, thresholds, data source), Auth, Household (collaboration), Rooms
├── data/                      ALL demo data (rooms, synthetic environment, scenarios) + dataset EDA summary
├── features/
│   ├── ml/                    Model catalogue, configs A–D, input validation, forecast workbench, method comparison, explanations
│   ├── guidance/              Rule-based recommendations
│   ├── rooms/ simulation/ collab/ environment/ prediction/
├── hooks/  lib/  pages/  services/  types/
backend/
├── aircasa_ml.py              Shared feature engineering + change-target wrapper (training AND inference)
├── train_models.py            Training and evaluation pipeline
├── main.py                    FastAPI server
├── tests/                     API and pipeline tests (pytest)
scripts/                       export_eda_summary.py, plot_results.py
docs/                          ML pipeline, model results, figures, API contract, guidance rules, simulation, room schema, Demo Day guide
```

---

## Known limitations

- **Dataset:** one heated house in Belgium, January–May 2016. Jakarta homes are warmer, more humid and not heated, and are outside the
  training range for almost every input. The app and API warn about this extrapolation. The reported accuracy does **not** transfer to
  Indonesian homes without local data. The test period is about three weeks long.
- **No real sensors:** indoor readings are synthetic in demo mode. The sensor endpoints in `main.py` are placeholders (ESP32 or similar is
  planned).
- **No live weather or air-quality API:** outdoor values are synthetic, and the weather endpoints are placeholders.
- **Room forecast in demo mode:** with trained models on, Overview and Recommendations use the trained model, but its inputs are synthetic demo
  readings (labelled as such). The past-forecast log on AI Forecast is still generated by the demo formula, because trained-model forecasts
  are not stored yet. With trained models off, the labelled demo formula is used.
- **Simulations:** the airflow arrows, heat estimates and 3D tinting are illustrative teaching-level physics, not CFD and not validated.
- **Model scope:** single 60-minute horizon. No inputs for windows, fans, AC, occupancy or sunlight, so the model cannot show the effect of
  those actions. There are no prediction intervals.
- **Accounts:** households and comments are stored in the browser (localStorage). Collaboration works between tabs on one device. This is not
  production-grade security.
- Room scan import is shown as *Not supported*.

### Scientific limitations respected in the UI
- Demo forecasts and the demo formula are never called trained AI results. Model metrics appear only from the backend results file.
- Correlation is shown as descriptive EDA and is never used as feature importance.
- Recommendations are labelled rule-based, and temperature differences are described as estimates, never as guaranteed cooling.
- Outdoor PM2.5 is labelled regional, not indoor. The app does not claim to reduce urban heat island intensity.

---

## Documentation

- [`docs/ML_PIPELINE.md`](docs/ML_PIPELINE.md): target, features, split, models, metrics, explainability, limitations
- [`docs/MODEL_RESULTS.md`](docs/MODEL_RESULTS.md): latest recorded training run (all metrics, ablation, extrapolation)
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md): FastAPI endpoints and payloads
- [`docs/GUIDANCE_RULES.md`](docs/GUIDANCE_RULES.md): recommendation rules and thresholds
- [`docs/SIMULATION.md`](docs/SIMULATION.md): airflow and heat model equations, assumptions and limitations
- [`docs/ROOM_SCHEMA.md`](docs/ROOM_SCHEMA.md): room JSON, including appliances
- [`docs/DEMO_DAY.md`](docs/DEMO_DAY.md): product story, live demo script, slide outline, Q&A, limitations

## Changelog

**0.4.1:** Overview and Recommendations use the trained model (selected on validation data), with model name, timestamps, test error and
extrapolation warnings, and an explicit unavailable state when the backend or sensor is missing. Rules keep their triggers; the forecast is
added to the ventilation card as context. Duplicate forecast requests are shared, and the 1 MB results file is cached for 30 s.

**0.4 (Demo Day)**
- ML pipeline v2:
  - change-target formulation
  - Configs C/D (last-hour trend, time of day)
  - shared feature code for training and inference
  - data-quality checks, bias/P90 metrics, extrapolation analysis, absolute-target ablation, markdown report
- API: new inputs, `features_used` and extrapolation `warnings`, graceful 503 for corrupt or incompatible models, hot reload of model files,
  configurable CORS, 33 pytest tests.
- App:
  - “Use trained models from the backend” toggle
  - Compare-all-methods table
  - four configs everywhere
  - plain-language results summary
  - all-config matrix and ablation card on Analytics
  - What-If uses the selected model and adds a time-of-day input
  - extrapolation warnings now use the true training range (16.1–24.6 °C, not the full-dataset range)

**0.3:** renamed to AirCasa. Added the forecast workbench, AI Model Analytics, What-If Simulator, prioritised recommendations and the 3D
Environment view.
