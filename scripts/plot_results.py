"""
Static figures from backend/models/model_results.json (for slides, the paper, or a backup if the live demo fails).
Every number comes from the results file written by backend/train_models.py; nothing is computed or estimated here.

    pip install -r backend/requirements-dev.txt
    python scripts/plot_results.py                      # writes docs/figures/*.png
"""
import argparse
import json
from datetime import datetime
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--results", type=Path, default=Path("backend/models/model_results.json"))
ap.add_argument("--out", type=Path, default=Path("docs/figures"))
args = ap.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
r = json.loads(args.results.read_text(encoding="utf-8"))

# AirCasa palette (forest green, teal, sage, ochre)
COL = {"persistence": "#8a8f87", "linear-regression": "#2f7f86", "random-forest": "#2f5d3a", "gradient-boosting": "#c07a2c"}
NAME = {"persistence": "Persistence", "linear-regression": "Linear Regression", "random-forest": "Random Forest", "gradient-boosting": "Gradient Boosting"}
CFG = {"indoor": "A · Indoor", "indoor-outdoor": "B · +Weather", "indoor-trend": "C · +Trend", "full": "D · All"}
plt.rcParams.update({"font.size": 10, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 150})
sel = r["selected"]


def metric(model, config, split):
    return next(m for m in r["metrics"] if m["model"] == model and m["config"] == config and m["split"] == split)


# 1. test MAE for every model and configuration
fig, ax = plt.subplots(figsize=(8, 4))
configs = list(CFG)
w = 0.26
base = metric("persistence", "indoor", "test")["mae"]
for i, m in enumerate(["linear-regression", "random-forest", "gradient-boosting"]):
    vals = [metric(m, c, "test")["mae"] for c in configs]
    ax.bar([x + (i - 1) * w for x in range(len(configs))], vals, w, label=NAME[m], color=COL[m])
ax.axhline(base, color=COL["persistence"], ls="--", lw=1.2, label=f"Persistence baseline ({base:.3f})")
ax.set_xticks(range(len(configs)), [CFG[c] for c in configs])
ax.set_ylabel("Test MAE (°C, lower is better)")
ax.set_title("60-minute forecast error on the held-out test period")
ax.legend(frameon=False, fontsize=8)
fig.tight_layout()
fig.savefig(args.out / "test_mae_by_config.png")
plt.close(fig)

# 2. actual vs predicted for the selected model, with persistence
series = next(p for p in r["predictions"] if p["model"] == sel["model"] and p["config"] == sel["config"])
pers = next(p for p in r["predictions"] if p["model"] == "persistence" and p["config"] == sel["config"])
t = [datetime.fromisoformat(p["t"]) for p in series["points"]]
fig, ax = plt.subplots(figsize=(9, 3.6))
ax.plot(t, [p["actual"] for p in series["points"]], color="#1f2a22", lw=1.2, label="Actual T2 (t+60)")
ax.plot(t, [p["predicted"] for p in series["points"]], color=COL[sel["model"]], lw=1, ls="--", label=f"{NAME[sel['model']]} ({CFG[sel['config']]})")
ax.plot(t, [p["predicted"] for p in pers["points"]], color=COL["persistence"], lw=0.8, alpha=0.7, label="Persistence")
ax.set_ylabel("°C")
ax.set_title("Actual vs predicted, test period (sampled)")
ax.legend(frameon=False, fontsize=8, ncol=3)
fig.autofmt_xdate()
fig.tight_layout()
fig.savefig(args.out / "actual_vs_predicted.png")
plt.close(fig)

# 3. residual histograms: selected model vs persistence
fig, ax = plt.subplots(figsize=(6, 3.6))
for s, color, label in ((pers, COL["persistence"], "Persistence"), (series, COL[sel["model"]], NAME[sel["model"]])):
    mids = [(b["from"] + b["to"]) / 2 for b in s["residualBins"]]
    widths = [b["to"] - b["from"] for b in s["residualBins"]]
    ax.bar(mids, [b["count"] for b in s["residualBins"]], widths, color=color, alpha=0.55, label=label)
ax.axvline(0, color="#1f2a22", lw=0.8, ls=":")
ax.set_xlabel("Residual, predicted − actual (°C)")
ax.set_ylabel("Test pairs")
ax.set_title("Residual distribution (test set)")
ax.legend(frameon=False, fontsize=8)
fig.tight_layout()
fig.savefig(args.out / "residuals.png")
plt.close(fig)

# 4. permutation importance for the selected model
LABEL = {"T2": "Indoor temp now", "RH_2": "Indoor humidity", "T_out": "Outdoor temp", "RH_out": "Outdoor humidity", "Windspeed": "Wind speed",
         "Tdewpoint": "Outdoor dew point", "dT_1h": "Change last hour", "hour_sin": "Time of day (sin)", "hour_cos": "Time of day (cos)"}
imp = sorted((i for i in r["importance"] if i["model"] == sel["model"] and i["config"] == sel["config"]), key=lambda i: i["importanceMean"])
fig, ax = plt.subplots(figsize=(6, 3.6))
ax.barh([LABEL.get(i["feature"], i["feature"]) for i in imp], [i["importanceMean"] for i in imp],
        xerr=[i["importanceStd"] for i in imp], color=COL[sel["model"]])
ax.set_xscale("symlog", linthresh=0.01)
ax.set_xlabel("Increase in validation MAE when shuffled (°C, symlog scale)")
ax.set_title(f"Permutation importance — {NAME[sel['model']]}, {CFG[sel['config']]}")
fig.tight_layout()
fig.savefig(args.out / "permutation_importance.png")
plt.close(fig)

print("wrote", ", ".join(sorted(p.name for p in args.out.glob("*.png"))), "to", args.out)
