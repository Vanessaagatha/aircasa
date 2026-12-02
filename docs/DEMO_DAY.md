# AirCasa — Jakarta AI Connect Demo Day guide

Every number in this document comes from the training run recorded in [`MODEL_RESULTS.md`](MODEL_RESULTS.md) (2026-12-02, seed 42). If you
re-train, re-check the numbers before presenting.

---

## A. Product explanation

**Problem.** Jakarta homes are hot and humid most of the year, and most households decide when to open windows, run a fan or switch on the AC
by feel. Opening a window when outside air is hotter, more polluted or about to bring rain makes the room worse. Running AC longer than needed
costs money and energy. People have no simple way to see where their room is heading in the next hour, or why a given action makes sense.

**Target users.**
- Urban households in rental and terraced houses (*rumah petak*, townhouses) and apartments, especially without central AC.
- Members of the same household who share decisions about the home.
- In future: kos/boarding-house owners and building managers who look after many rooms.

**Proposed solution.** AirCasa is environmental decision support for the home. It:
1. Shows indoor and outdoor conditions in one place (room sensors, weather, PM2.5 — synthetic in this prototype).
2. **Forecasts the room temperature 60 minutes ahead** with a machine learning model that was compared against a no-change baseline.
3. Turns conditions and the forecast into **transparent recommendations**. Each one states its priority, action, reason, the conditions that
   triggered it, the data used, and its limitations.
4. Lets people ask **what if**: change the conditions and compare the forecast and recommendations side by side.
5. Visualises the room in **3D** and supports household collaboration.

**AI implementation.**
- Supervised regression on the public UCI Appliances Energy dataset (19,723 forecast pairs at 10-minute resolution).
- Four methods: persistence baseline, Linear Regression, Random Forest, Gradient Boosting. Four input configurations, from one sensor up to
  sensor, trend, time of day and weather.
- Chronological 70/15/15 split, model selection on validation data only, and a single evaluation on the held-out test set.
- Explainability: permutation importance, actual-vs-predicted and residual analysis, a plain-language “Why this prediction?” panel, and
  extrapolation warnings.
- Served through a FastAPI backend that validates inputs and uses exactly the same feature code as training.

**Key innovations / what makes it credible.**
- **Honest baseline.** Every model is measured against “the temperature won’t change”, which is a strong baseline for indoor temperature. The
  app shows where models lose to it as well as where they win.
- **A real ML finding.** The first version’s tree models were about twice as bad as the baseline on new data. Diagnosis showed the test month
  was warmer than anything in training, and trees cannot extrapolate. Predicting the *change* instead of the temperature fixed it.
- **The room’s own last-hour trend matters most.** Adding it cut the error far more than adding outdoor weather. A single cheap sensor with a
  little memory is therefore the most valuable input, which is good news for low-cost hardware.
- **Rules where rules belong.** Recommendations are transparent, checkable rules, kept separate from the ML forecast. Nothing is generated or
  hidden.
- **Labelled uncertainty everywhere.** Demo data, placeholders, extrapolation and illustrative physics are all marked as such.

**Real-world impact (potential, not yet measured).**
- Helps households time ventilation and cooling: open windows when it helps, keep them closed when it would bring in heat, rain or PM2.5.
- Supports energy saving by acting before the room overheats instead of after. AirCasa does not yet measure energy savings or comfort
  outcomes, and does not claim them.
- Uses low-cost hardware: the best configuration needs one temperature/humidity sensor plus a clock, and does not depend on a weather service.

---

## B. Live demo flow (about 4 minutes)

### Before going on stage (checklist)
- [ ] `cd backend && python train_models.py` has been run on the demo laptop (`backend/models/` exists).
- [ ] `uvicorn main:app --port 8000` is running, and `npm run dev` (or `npm run build && npm run preview`) is running.
- [ ] Logged in as **demo@aircasa.app / demo1234**, room **Master bedroom** selected.
- [ ] **Settings → Data sources:** *Use trained models from the backend* is **on**, and *Test connection* says “trained models found”.
- [ ] Scenario set to **Typical day**. Light theme for the projector, browser zoom 90–100 %.
- [ ] Tabs pre-opened: Overview, AI Forecast, AI Model Analytics, What-If, Recommendations.
- [ ] Backup: screenshots plus `docs/figures/*.png` in the slide deck, in case the Wi-Fi or the laptop fails.

### Script

| Time | Screen | What to say / do |
|---|---|---|
| 0:00–0:30 | **Landing → Overview** | “This is AirCasa. It helps a household understand its room, predict where the temperature is going, and decide what to do. Everything you see from sensors and weather today is labelled demo data. The models are real and trained on a public dataset.” Point to the comfort status, indoor vs outdoor, and the demo-mode badge. In **Next 60 minutes**, point to the **Trained ML model** badge: “this forecast comes from the trained model, and it says which model, how accurate it was on unseen data, and that today’s inputs are demo readings.” |
| 0:30–1:00 | **Overview / Environmental Data** | “Indoors it is about 29–30 °C and humid. Outdoors is hotter. PM2.5 is a regional estimate, not indoor air.” Show the indoor/outdoor cards and the 3D room thumbnail. |
| 1:00–2:00 | **AI Forecast** | Click **Use the selected model** → Gradient Boosting, Config D. “It takes the current reading, how much the room changed in the last hour, the time of day and the weather, and predicts 60 minutes ahead.” Point to the forecast and the expected change. Scroll to **Compare all methods** → *Compare*. “Same inputs, four methods. The right-hand columns show how wrong each method was on data it had never seen.” Point to the amber extrapolation warning: “and it tells us honestly that a Jakarta room is outside what it learned from.” |
| 2:00–2:50 | **AI Model Analytics** | The plain-words card: “On 2,959 unseen forecasts the selected model was off by **0.26 °C** on average, against **0.36 °C** for assuming no change: **27 % less error**.” Show the all-config table: “the room’s own recent trend helps far more than outdoor weather.” Show the ablation card: “Our first version was *worse* than doing nothing on new data. May was warmer than anything it trained on, and tree models can’t extrapolate. Predicting the change fixed it.” |
| 2:50–3:40 | **What-If Simulator** | (It opens with the selected model.) Drag **Indoor change over the last hour** from 0.3 to **1.5 °C**: “if the room has been warming fast, the model expects it to keep warming.” The modified forecast rises by about **+0.4 °C**. Then drag **Rain probability** to **70 %**: a new **Rain-related window reminder (Medium)** appears under “New in the scenario”. If asked about outdoor temperature: “lowering it barely changes this model’s forecast, which matches its feature importance. It learned from a heated Belgian house, and that is exactly why we need local Jakarta data.” Point to the banner: “input-based scenario analysis, not a physics simulation.” |
| 3:40–4:20 | **Recommendations** | Point to the **forecast panel** at the top: “this is the ML prediction, one input to the rules.” Then open the top card. “Every recommendation shows priority, action, reason, the exact conditions that triggered it, the data it used and its limits. These are transparent rules, not AI-generated text, and you can see the forecast listed as data the rule used.” Optional: **Settings → Demo scenario → Hot spell** to show a high-priority overheating card. |
| 4:20–4:40 | Close | “Next step: real ESP32 sensors and BMKG weather in Jakarta homes, then re-train and re-evaluate on local data.” |

**If the backend fails on stage:** say “the trained-model server isn’t reachable, and the app says so instead of inventing a number.” Show
that the baseline still works, then switch to the backup figures.

---

## C. Presentation outline (7 slides)

1. **Problem.** Hot, humid Jakarta homes; decisions about windows, fans and AC are made by feel; the wrong choice brings in heat, rain or
   PM2.5 and wastes energy. One photo plus one sentence.
2. **Proposed solution.** AirCasa: monitor → forecast 60 minutes → recommend → what-if → collaborate. A five-icon flow and a product
   screenshot.
3. **How AirCasa works.** The architecture diagram from the README: sensors/weather (demo today) → FastAPI + trained models → React app with
   rule engine and 3D room. Label which parts are real and which are demo.
4. **AI & ML implementation.**
   - UCI dataset, 19,723 pairs.
   - Target: T2 at +60 min, learned as the change.
   - 4 methods × 4 configs, chronological 70/15/15 split, selection on validation.
   - Figure: `docs/figures/test_mae_by_config.png`.
5. **Product demonstration.** Live demo (section B), with backup screenshots hidden behind this slide.
6. **Results and impact.**
   - Test MAE **0.264 °C vs 0.360 °C** for persistence: **26.6 % lower**. Figure: `docs/figures/actual_vs_predicted.png`.
   - Lessons: trend beats weather; predicting the change fixes extrapolation; Gradient Boosting on config B is worse than baseline (shown
     honestly).
   - Impact framed as potential.
7. **Limitations & future development.**
   - Belgian winter data, no real sensors yet, no live weather, illustrative airflow.
   - Next: ESP32 sensor pilot in Jakarta homes → retrain on local data; BMKG/Open-Meteo weather and ISPU air quality; prediction intervals;
     window/fan/AC as model inputs; multi-device sync.

---

## D. Technical limitations (say these before the judges ask)

| Area | Limitation |
|---|---|
| Dataset | One heated house in Belgium, Jan–May 2016. Jakarta conditions (28–32 °C indoors, 60–80 % RH, 30 °C+ outdoors) are **outside the training range**, so every forecast for a Jakarta home is an extrapolation and the app says so. The test period is about 3 weeks, with no cross-validation over multiple periods and no confidence intervals. |
| Accuracy claims | The 0.26 °C MAE is valid for that Belgian house in May 2016 only. It has **not** been measured in Indonesian homes. |
| Sensors | No real sensor integration. Indoor readings are synthetic in demo mode, and the sensor API endpoints are placeholders. |
| Weather | No live weather or air-quality API. Outdoor values and PM2.5 are synthetic, and the endpoints are placeholders. |
| Simulations | Airflow arrows, heat estimates and 3D tinting are illustrative, teaching-level physics, not CFD or validated thermal simulation. |
| What-If | Changes only the model inputs. Opening windows, fans and AC are not model inputs, so their effect is not predicted by the model. |
| Room forecast inputs | Overview and Recommendations use the trained model, but on synthetic demo readings (labelled). The past-forecast log on AI Forecast is still the demo formula. |
| Model behaviour | The models sometimes overshoot sharp warm-up peaks (visible in the actual-vs-predicted chart). Configs C/D need one hour of sensor history. |
| Accounts & data | Accounts and collaboration live in browser storage. This is not production security and there is no multi-device sync. |

## Likely judge questions

- **“Why not deep learning or an LSTM?”** With about 14k training rows and one house, a well-validated classical model with a strong baseline
  is more defensible. The pipeline can take more models once local data exists.
- **“Is 0.26 °C good?”** The temperature changed by 0.36 °C per hour on average in the test period (the persistence error), and the model
  removes about a quarter of that error. It is useful as a direction-of-change signal, not as a precision instrument.
- **“How do you avoid data leakage?”** The split is chronological. Features use only the present and the past, and automated tests check this
  against the raw CSV. The model is selected on validation and the test set is used once.
- **“Why did the best test model not get selected?”** Selecting on test results would be test-set selection, so we report Random Forest C
  (0.239 °C) honestly but keep the validation choice.
- **“Why doesn’t outdoor temperature change the forecast?”** In the training house, heating kept the room stable, so within one hour the
  room’s own trend predicted far more than the weather (permutation importance: about 0.17–0.20 °C for the last-hour change vs ≤ 0.02 °C
  for outdoor temperature). In a naturally ventilated Jakarta home this will likely differ, which is why local data is the next step.
- **“What happens without the backend?”** The app still works: the baseline runs in the browser, and every unavailable model result is a
  labelled placeholder.
