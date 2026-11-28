# AirCasa

**Understand your space. Predict your environment. Make smarter decisions.**

AI-based environmental decision support for homes: a 60-minute indoor temperature forecast (baseline + three machine learning models),
rule-based recommendations, what-if scenarios and an interactive 3D room. PKM-AI 2026 prototype, BINUS University.

> **Prototype status.** The app runs on clearly labelled **demo data** by default. No sensor or weather API is connected.
> In demo mode only the persistence baseline and a labelled *demo formula (not ML)* can forecast. Trained models and their accuracy appear **only**
> after you run `backend/train_models.py` and connect the backend; until then the app shows labelled placeholders.
> Airflow and heat views are **illustrative**, not a validated physical simulation.

---

## Quick start

Requirements: **Node.js 20.19+ or 22.12+** (tested on Node 22) and npm.

```bash
cd aircasa
npm install
npm run dev
```

Open http://localhost:5173 and choose **Log in**.

| Demo account | Email | Password | Role |
|---|---|---|---|
| Owner | `demo@aircasa.app` | `demo1234` | Owner of “Rumah Tebet” |
| Household member | `sari@aircasa.app` | `demo1234` | Editor |

The login page has one-click buttons for both. You can also create a new account (it joins the household as a viewer, or with the invited role if
an owner invited that email).

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run lint` | Run oxlint |

When hosting the static build, route unknown paths to `index.html` so deep links such as `/app/rooms` work.

### Presenting tips
- **Try collaboration live:** log in as the owner in one tab with *Keep me logged in* unticked, and as Sari in a second tab. Edits, comments, activity
  and “online now” avatars sync between the tabs.
- **Settings → Data sources → Demo scenario** switches between *Typical day*, *Hot spell*, *Rain incoming*, *Poor outdoor air*, *Sensor offline* and
  *Model unavailable* to show each guidance rule, alert and missing-data state.
- **Airflow Lab:** untick windows, change wind direction or add an air conditioner to a room to compare scenarios.
- **Theme:** the sun/moon button in the top bar cycles light, dark and system.
- **Settings → Privacy & data → Clear all local data** resets everything to the demo state.

---

## What’s new in 0.3 — AirCasa

| Area | Details |
|---|---|
| Brand & design | Renamed to **AirCasa**. Forest green, teal, sage and ivory palette, new logo, subtle fade-up animations. Tagline: *Understand your space. Predict your environment. Make smarter decisions.* |
| Navigation | Seven main pages: Overview, My Room, AI Forecast, Recommendations, What-If Simulator, AI Model Analytics, About AirCasa. Environmental Data, History and Airflow Lab moved to “More”. |
| AI Forecast | Forecast workbench: choose Persistence, Linear Regression, Random Forest or Gradient Boosting, choose Config A or B, enter or load inputs (validated, with extrapolation warnings), get current / predicted / change. The chart shows history plus **one point at t + 60 min** (no invented intermediate values). |
| Why this prediction? | Inputs used, plain-language method explanation, **permutation importance from the trained model** (placeholder until trained), limitations. Correlation is never shown as importance. |
| ML pipeline | `backend/train_models.py` (chronological 70/15/15 split, 4 methods × 2 configs, MAE/RMSE, permutation importance) and new FastAPI endpoints `/api/v1/ml/predict`, `/api/v1/ml/results`, `/api/v1/ml/models`. |
| AI Model Analytics | Genuine dataset overview and EDA computed from the CSV (distribution, trends, correlation, heatmap), feature engineering, workflow, model cards, comparison table, actual vs predicted, residuals, Config A/B toggle, completed vs planned. Model results are labelled placeholders until the training script has been run. |
| What-If Simulator | Sliders for indoor/outdoor temperature and humidity, wind, PM2.5, rain probability; original vs modified forecast and recommendations. Labelled *illustrative input-based scenario analysis*. |
| Recommendations | Each card shows **Priority (High / Medium / Low)**, recommended action, reason, triggering conditions, data used and limitations. |
| My Room (3D) | New *Environment* view: clickable temperature/humidity markers, warm/cool tint, open/close toggle per window with illustrative airflow arrows. *Edit layout* keeps the original editor. |

## Machine learning: train and connect the models

The frontend never contains model results. To get genuine forecasts and metrics:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python train_models.py --csv path/to/energydata_complete.csv   # writes backend/models/
uvicorn main:app --reload --port 8000
```

Then in the app: **Settings → Data sources → FastAPI**, URL `http://localhost:8000`, *Test connection*. The AI Forecast page can now run Linear
Regression, Random Forest and Gradient Boosting, and AI Model Analytics shows the real MAE/RMSE, permutation importance, actual-vs-predicted and
residual charts. Split ratios, hyperparameters and the random seed are constants at the top of `train_models.py`; report the values you used.
See `docs/ML_PIPELINE.md` for details.

To refresh the dataset statistics shown on AI Model Analytics after changing the CSV:

```bash
python scripts/export_eda_summary.py --csv path/to/energydata_complete.csv
```

---

## Pages

| Route | Page |
|---|---|
| `/` | Landing page |
| `/login`, `/register` | Authentication with demo accounts and invite codes |
| `/app` | Overview dashboard: comfort status, indoor/outdoor metrics, next-60-minute forecast, top recommendation |
| `/app/rooms` | My Room: 3D Environment view (markers, tint, window toggles) and layout editor |
| `/app/prediction` | AI Forecast workbench, "Why this prediction?", evaluation, automatic forecast log |
| `/app/guidance` | Recommendations with priority, action, reason, triggering conditions and data |
| `/app/what-if` | What-If Simulator |
| `/app/analytics` | AI Model Analytics |
| `/app/about` | About AirCasa |
| `/app/environment` | Environmental data: weather, outlook, PM2.5, room sensors |
| `/app/history` | Environmental history charts and CSV export |
| `/app/simulation` | Airflow Lab (illustrative airflow and heat estimates) |
| `/app/household` | Members, invitations, roles, activity |
| `/app/profile`, `/app/settings/:section` | Profile and settings |

---|---|
| `/` | Landing page with live 3D room, features, how it works, audience, limitations |
| `/login`, `/register` | Authentication with demo accounts and invite codes |
| `/app` | Dashboard: home air summary, alerts, indoor/outdoor metrics, rooms, selected-room details, forecast, top guidance |
| `/app/rooms` | Room editor: dimensions, orientation, openings, appliances, comments, JSON import/export, interactive 3D |
| `/app/simulation` | Airflow & heat what-if simulation |
| `/app/household` | Members, invitations, roles, activity, recent comments |
| `/app/environment` | Weather, 12-hour outlook, PM2.5, room sensors |
| `/app/prediction` | 60-minute forecast, observed vs forecast, inputs, model card, history |
| `/app/guidance` | Rule-based guidance with the five required sections and rule evaluation panel |
| `/app/history` | Charts with date range, room filter, brush zoom, CSV export |
| `/app/profile` | Your profile |
| `/app/settings/:section` | Detailed settings |

---

## Project structure

```
src/
├── App.tsx                    Routes, providers, auth guards
├── components/                UI primitives, Avatar, ThemeToggle, MetricCard, charts, layout (AppShell, navigation)
├── context/                   Settings (theme, thresholds, assumptions), Auth, Household (collaboration), Rooms
├── data/                      ALL demo data: rooms, synthetic environment, scenarios
├── features/
│   ├── rooms/                 Geometry, schema, 3D scene, appliances (catalogue, meshes, editor), previews
│   ├── simulation/            Solar position, ventilation, heat balance, airflow visualisation
│   ├── collab/                Room comments
│   ├── ml/                    Model catalogue, input validation, forecast workbench, explanations, placeholders
│   ├── environment/ prediction/ guidance/
├── hooks/  lib/  pages/  services/  types/
backend/                       FastAPI server (main.py), training pipeline (train_models.py), requirements.txt
scripts/export_eda_summary.py  Regenerates src/data/edaSummary.ts from the CSV
docs/                          API contract, room schema, guidance rules, simulation method
```

Data flow is unchanged: pages call hooks → services → demo generators or the FastAPI client. Accounts and collaboration live in
`services/authService.ts` and `context/HouseholdContext.tsx` and use the same storage keys a backend version would replace.

---

## Implemented vs not implemented

### Implemented
- Everything listed above, plus the 0.1 features: working navigation, editable 3D room with draggable openings, JSON save/load, interactive charts,
  guidance cards, empty/loading/error states, demo scenarios, FastAPI service layer and connection test.

### Not implemented (by design for this prototype)
- **No bundled model results.** Training runs on your machine with `backend/train_models.py`; the app shows placeholders until then.
- **No real sensors, weather or air-quality APIs.**
- **No server-side accounts or sync.** Accounts, households and comments are stored in this browser. Collaboration works between tabs and
  windows on one device; multi-device sync and emailed invitations need a backend. This is not production-grade security.
- **No CFD and no validated thermal simulation.** The model is a teaching-level estimate with stated assumptions and ranges.
- Room scan import (shown as *Not supported*).

### Scientific limitations respected in the UI
- Airflow paths are labelled illustrative; Airflow Lab and the 3D Environment view state that they are not a validated physical simulation.
- Temperature differences between scenarios are shown as ranges and described as model estimates, never as guaranteed degrees of cooling.
- Demo forecasts are never called trained AI results. Outdoor PM2.5 is labelled regional, not indoor.
- The app does not claim to reduce urban heat island intensity.

---

## Documentation

- `docs/ML_PIPELINE.md` — target, features, split, models, metrics, explainability, how results reach the app
- `docs/API_CONTRACT.md` — FastAPI endpoints and payloads
- `docs/ROOM_SCHEMA.md` — room JSON, including appliances
- `docs/GUIDANCE_RULES.md` — guidance rules and thresholds
- `docs/SIMULATION.md` — airflow and heat model equations, assumptions and limitations
