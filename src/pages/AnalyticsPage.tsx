import { useMemo, useState, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Check, CircleDashed, Clock, Info, TriangleAlert } from 'lucide-react'
import { Badge, Card, CardHeader, ErrorState, PageHeader, Segmented, Skeleton } from '@/components/ui'
import { ChartTooltip, SeriesLegend, axisPropsFor, useChartTheme } from '@/components/charts/chartTheme'
import { EDA_SUMMARY as EDA } from '@/data/edaSummary'
import { COLUMN_LABEL, CONFIG_COLUMNS, CONFIG_IDS, CONFIG_LETTER, FEATURE_CONFIGS, MODELS, MODEL_BY_ID, type FeatureConfigId, type ModelId } from '@/features/ml/models'
import { ExperimentPlaceholder, ResultBadge } from '@/features/ml/Placeholder'
import { useModelResults } from '@/features/ml/useModelResults'
import { useSettings } from '@/context/SettingsContext'
import { cn } from '@/lib/utils'
import type { ModelResults } from '@/services/mlService'

function useModelColors(): Record<ModelId, string> {
  const C = useChartTheme()
  return {
    persistence: C.series.pm25,
    'linear-regression': C.series.humidity,
    'random-forest': C.series.indoor,
    'gradient-boosting': C.series.outdoor,
  }
}

function Section({ id, eyebrow, title, description, children }: { id: string; eyebrow: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="mb-4 mt-10 first:mt-0">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-breeze-600 uppercase">{eyebrow}</p>
        <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {description && <p className="mt-1 max-w-3xl text-[13.5px] leading-6 text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="tabular mt-1 text-[22px] leading-tight font-semibold tracking-[-0.02em] text-ink">{value}</p>
      {note && <p className="mt-1 text-[11px] leading-4 text-ink-muted">{note}</p>}
    </div>
  )
}

const NAV = [
  ['dataset', 'Dataset'],
  ['eda', 'Exploratory analysis'],
  ['features', 'Feature engineering'],
  ['workflow', 'Workflow'],
  ['models', 'Models'],
  ['results', 'Results'],
  ['errors', 'Error analysis'],
  ['status', 'Status'],
] as const

export default function AnalyticsPage() {
  const { settings } = useSettings()
  const results = useModelResults()
  const [chosen, setConfig] = useState<FeatureConfigId | null>(null)
  const r = results.data
  // Default to the configuration of the model selected on validation data, once results are loaded.
  const config: FeatureConfigId = chosen ?? r?.selected?.config ?? 'full'
  const genuine = !!r

  return (
    <div>
      <PageHeader
        title="AI Model Analytics"
        description="How the 60-minute living-room temperature forecast was built and evaluated: data, exploratory analysis, features, models and results."
        actions={
          <Segmented<FeatureConfigId>
            ariaLabel="Feature configuration"
            size="sm"
            value={config}
            onChange={setConfig}
            options={CONFIG_IDS.map((c) => ({ value: c, label: `Config ${CONFIG_LETTER[c]}` }))}
          />
        }
      />

      <div
        role="note"
        className={cn(
          'mb-6 flex flex-col gap-2 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:gap-4',
          genuine ? 'border-breeze-200 bg-breeze-50' : 'border-line-strong border-dashed bg-surface',
        )}
      >
        <span className={cn('inline-flex shrink-0 items-center gap-2 text-[13px] font-bold tracking-wide', genuine ? 'text-breeze-700' : 'text-ink-soft')}>
          {genuine ? <Check className="size-4" /> : <CircleDashed className="size-4" />}
          {genuine ? 'EXPERIMENT RESULTS LOADED' : 'MODEL RESULTS: PLACEHOLDERS'}
        </span>
        <span className="text-[13px] leading-5 text-ink-soft">
          {genuine
            ? `Model metrics come from the backend results file generated ${new Date(r.generatedAt).toLocaleString('en-GB')}. Dataset statistics below are computed from the CSV.`
            : settings.dataMode === 'demo'
              ? 'Dataset statistics and EDA below are genuine (computed from the CSV). Model metrics, predictions and importance appear only after you run backend/train_models.py, start the backend and turn on “Use trained models from the backend” in Settings → Data sources.'
              : 'The backend is connected but has no results yet. Run backend/train_models.py, then reload this page.'}
        </span>
      </div>

      <nav aria-label="Sections" className="scrollbar-thin -mx-1 mb-2 flex gap-1 overflow-x-auto px-1 pb-2">
        {NAV.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-line bg-surface px-3 py-1 text-xs whitespace-nowrap text-ink-soft hover:border-breeze-300 hover:text-ink">
            {label}
          </a>
        ))}
      </nav>

      {r && <SummarySection results={r} />}
      <DatasetSection />
      <EdaSection />
      <FeatureSection config={config} />
      <WorkflowSection results={r} />
      <ModelsSection />

      <Section
        id="results"
        eyebrow="Results"
        title={`Model comparison — ${FEATURE_CONFIGS[config].label}`}
        description="Mean absolute error (MAE) and root mean squared error (RMSE) in °C. Lower is better. Models are compared on validation data; the test set is reported once for the final assessment."
      >
        {results.loading ? (
          <Skeleton className="h-64 w-full" />
        ) : results.error ? (
          <ErrorState error={results.error} onRetry={results.reload} />
        ) : (
          <ResultsSection results={r} config={config} />
        )}
        {r && <AllConfigsCard results={r} config={config} onPick={setConfig} />}
        {r?.ablation?.length ? <AblationCard results={r} /> : null}
      </Section>

      <Section id="errors" eyebrow="Error analysis" title="Actual vs predicted, and residuals" description="Test-set behaviour of each model for the selected configuration.">
        {results.loading ? <Skeleton className="h-64 w-full" /> : <ErrorSection key={r?.selected?.model ?? 'none'} results={r} config={config} />}
      </Section>

      <StatusSection genuine={genuine} />
    </div>
  )
}

// ------------------------------------------------------------------ dataset
function DatasetSection() {
  return (
    <Section
      id="dataset"
      eyebrow="Dataset overview"
      title="UCI Appliances Energy Prediction"
      description="Sensor data from one low-energy house in Stambruges, Belgium, with weather from the nearby Chièvres airport station. Indoor temperature and humidity were recorded every 10 minutes in nine areas. AirCasa uses the living room (T2, RH_2) as its target room."
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Observations" value={EDA.rows.toLocaleString()} note={`${EDA.columns} variables`} />
        <Stat label="Period" value={`${EDA.start.slice(0, 10)}`} note={`to ${EDA.end.slice(0, 10)}`} />
        <Stat label="Sampling interval" value={`${EDA.intervalMinutes} min`} note="Regular, no gaps" />
        <Stat label="Missing / duplicates" value={`${EDA.missingValues} / ${EDA.duplicateRows}`} note="Missing values / duplicate rows" />
        <Stat label="Target pairs after shift" value={EDA.pairsAfterShift.toLocaleString()} note="T2(t) paired with T2(t + 60 min)" />
        <Stat label="Mean T2" value={`${EDA.t2.mean} °C`} note={`SD ${EDA.t2.sd} °C`} />
        <Stat label="T2 range" value={`${EDA.t2.min}–${EDA.t2.max} °C`} note={`Median ${EDA.t2.median} °C`} />
        <Stat
          label="Mean |60-min change|"
          value={`${EDA.meanAbsChange60} °C`}
          note="Descriptive statistic of the data, not a model error"
        />
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-ink-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Source: {EDA.source}. All numbers on this section and the next are computed from the CSV by <code className="font-mono">scripts/export_eda_summary.py</code>.
      </p>
    </Section>
  )
}

// ------------------------------------------------------------------ EDA
function EdaSection() {
  const C = useChartTheme()
  const axis = axisPropsFor(C)
  const [trend, setTrend] = useState<'daily' | 'hourly'>('daily')
  // one element type for Recharts (daily rows use `date`, hourly rows use `hour`)
  const trendData: Record<string, string | number>[] = trend === 'daily' ? EDA.daily : EDA.hourly
  const histData = EDA.histogram.map((b) => ({ ...b, label: `${b.from.toFixed(1)}`, outlier: b.from >= EDA.t2.upperFence }))
  const corr = EDA.correlationWithTarget

  return (
    <Section
      id="eda"
      eyebrow="Exploratory data analysis"
      title="What the data looks like"
      description="Distribution, trends and associations in the raw data, before any model is trained."
    >
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Distribution of living room temperature (T2)" description={`Right-skewed (skewness ${EDA.t2.skew}). ${EDA.t2.outliersUpper} readings (${((EDA.t2.outliersUpper / EDA.rows) * 100).toFixed(1)}%) lie above the IQR upper fence of ${EDA.t2.upperFence} °C, mostly in May.`} />
          <div className="h-[260px] p-5 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap={1}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="label" {...axis} interval={3} tickFormatter={(v: string) => `${Number(v).toFixed(0)}°`} />
                <YAxis {...axis} width={48} />
                <Tooltip
                  cursor={{ fill: C.grid }}
                  content={<ChartTooltip unit="" formatLabel={(l) => `${l}–${(Number(l) + 0.5).toFixed(1)} °C`} />}
                />
                <Bar dataKey="count" name="Readings" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {histData.map((d) => (
                    <Cell key={d.from} fill={d.outlier ? C.series.outdoor : C.series.indoor} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="px-5 pb-4">
            <SeriesLegend
              items={[
                { key: 'in', label: 'Within IQR fences', color: C.series.indoor },
                { key: 'out', label: `Above upper fence (> ${EDA.t2.upperFence} °C)`, color: C.series.outdoor },
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Temperature trends"
            description={trend === 'daily' ? 'Daily means. Indoor T2 is held fairly stable by heating while outdoor temperature varies widely.' : 'Average by hour of day across the whole period.'}
            action={
              <Segmented
                ariaLabel="Trend view"
                size="sm"
                value={trend}
                onChange={setTrend}
                options={[
                  { value: 'daily', label: 'Daily' },
                  { value: 'hourly', label: 'By hour' },
                ]}
              />
            }
          />
          <div className="h-[260px] p-5 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis
                  dataKey={trend === 'daily' ? 'date' : 'hour'}
                  {...axis}
                  minTickGap={36}
                  tickFormatter={(v: string | number) =>
                    trend === 'daily' ? new Date(String(v)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : `${String(v).padStart(2, '0')}h`
                  }
                />
                <YAxis {...axis} width={48} tickFormatter={(v: number) => `${v.toFixed(0)}°`} />
                <Tooltip content={<ChartTooltip unit="°C" formatLabel={(l) => (trend === 'daily' ? String(l) : `${String(l).padStart(2, '0')}:00`)} />} />
                <Line dataKey="T2" name="Living room (T2)" stroke={C.series.indoor} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line dataKey="T_out" name="Outdoor (T_out)" stroke={C.series.outdoor} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="px-5 pb-4">
            <SeriesLegend
              items={[
                { key: 't2', label: 'Living room (T2)', color: C.series.indoor },
                { key: 'out', label: 'Outdoor (T_out)', color: C.series.outdoor },
              ]}
            />
            <p className="mt-2 text-xs text-ink-muted">
              Monthly mean T2: {EDA.monthly.map((m) => `${m.month.slice(0, 3)} ${m.T2.toFixed(1)}`).join(' · ')} °C.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Correlation with the target T2(t + 60 min)"
            description="Pearson correlation. This shows linear association only — it is not feature importance and does not imply cause and effect."
          />
          <div className="space-y-1.5 p-5 pt-2">
            {corr.map((c) => (
              <div key={c.feature} className="grid grid-cols-[96px_1fr_52px] items-center gap-3 text-xs">
                <span className="truncate font-mono text-ink-soft">{c.feature}</span>
                <span className="relative h-3 rounded-full bg-canvas">
                  <span className="absolute top-0 bottom-0 left-1/2 w-px bg-line-strong" />
                  <span
                    className="absolute top-0 bottom-0 rounded-full"
                    style={{
                      left: c.r >= 0 ? '50%' : `${50 + c.r * 50}%`,
                      width: `${Math.abs(c.r) * 50}%`,
                      background: c.r >= 0 ? C.series.humidity : C.series.outdoor,
                    }}
                  />
                </span>
                <span className="tabular text-right text-ink">{c.r.toFixed(3)}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Correlation matrix — model variables" description="Pearson r between the inputs used by Config B and the target. Strongly related inputs (e.g. T_out and Tdewpoint) carry overlapping information." />
          <div className="scrollbar-thin overflow-x-auto p-5 pt-2">
            <Heatmap />
          </div>
        </Card>
      </div>
    </Section>
  )
}

function Heatmap() {
  const C = useChartTheme()
  const { labels, values } = EDA.matrix
  return (
    <table className="mx-auto border-separate border-spacing-1 text-[11px]">
      <thead>
        <tr>
          <th />
          {labels.map((l) => (
            <th key={l} className="h-16 w-12 align-bottom font-mono font-normal text-ink-muted">
              <span className="inline-block origin-bottom-left -rotate-45 whitespace-nowrap translate-x-3">{l}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {values.map((row, i) => (
          <tr key={labels[i]}>
            <th className="pr-2 text-right font-mono font-normal whitespace-nowrap text-ink-muted">{labels[i]}</th>
            {row.map((v, j) => {
              const a = Math.abs(v)
              return (
                <td
                  key={j}
                  title={`${labels[i]} × ${labels[j]}: r = ${v.toFixed(2)}`}
                  className="tabular size-12 rounded-md text-center font-medium"
                  style={{
                    background: `color-mix(in srgb, ${v >= 0 ? C.series.humidity : C.series.outdoor} ${Math.round(a * 85)}%, transparent)`,
                    color: a > 0.55 ? '#fff' : undefined,
                  }}
                >
                  {v.toFixed(2)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ------------------------------------------------------------------ features
function FeatureSection({ config }: { config: FeatureConfigId }) {
  return (
    <Section
      id="features"
      eyebrow="Feature engineering"
      title="Turning a time series into a supervised problem"
      description="Each row at time t is paired with the living-room temperature six rows (60 minutes) later. Inputs are restricted to values AirCasa can obtain at time t from a room sensor and a weather service."
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <Clock className="size-4 text-breeze-600" /> Target construction
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-canvas p-3 font-mono text-[12px] leading-5 text-ink-soft">{`target = T2.shift(-6)        # t + 60 min
dT_1h  = T2 - T2.shift(6)    # last hour
learn  = target - T2         # the change
pairs  = rows with both
       = ${(EDA.pairsAfterShift - 6).toLocaleString()} of ${EDA.rows.toLocaleString()}`}</pre>
          <p className="mt-3 text-xs leading-5 text-ink-muted">
            The first and last six rows lack a past or future value and are dropped, so every configuration is scored on the same rows. Rows are never shuffled. The ML
            models learn the 60-minute change and add it to the current temperature.
          </p>
        </Card>
        {CONFIG_IDS.map((id) => {
          const c = FEATURE_CONFIGS[id]
          return (
            <Card key={id} className={cn('p-5 transition-shadow', id === config && 'ring-2 ring-breeze-400')}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-ink">{c.label}</p>
                {id === config && <Badge tone="sage">Selected</Badge>}
              </div>
              <p className="mt-1 text-xs leading-5 text-ink-muted">{c.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {CONFIG_COLUMNS[id].map((f) => (
                  <span key={f} className="rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-soft">
                    {f}
                  </span>
                ))}
              </div>
              {c.derived.length > 0 && <p className="mt-3 text-[11px] leading-4 text-ink-muted">Derived: {c.derived.join('; ')}</p>}
            </Card>
          )
        })}
      </div>
    </Section>
  )
}

// ------------------------------------------------------------------ workflow
function WorkflowSection({ results }: { results: ModelResults | null }) {
  const steps = [
    ['Load & sort', 'Read CSV, sort by timestamp, check 10-minute spacing'],
    ['Target', 'T2 shifted by −6 rows (t + 60 min); models learn the change'],
    ['Features', 'Configs A–D; dew point, last-hour change and time of day derived'],
    ['Chronological split', results ? `${Math.round(results.split.train * 100)} / ${Math.round(results.split.validation * 100)} / ${Math.round(results.split.test * 100)} train/val/test` : 'Train → validation → test, no shuffling'],
    ['Train', 'Persistence, Linear, Random Forest, Gradient Boosting'],
    ['Select', 'Lowest validation MAE'],
    ['Test once', 'Report MAE and RMSE on unseen test data'],
    ['Explain', 'Permutation importance on validation data'],
  ]
  return (
    <Section id="workflow" eyebrow="Workflow" title="Experiment pipeline" description="Implemented in backend/train_models.py. The test set is held back until the end so it does not influence model choice.">
      <Card className="p-5">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([t, d], i) => (
            <li key={t} className="relative rounded-xl border border-line bg-canvas/60 p-3">
              <span className="tabular grid size-6 place-items-center rounded-full bg-breeze-800 text-[11px] font-semibold text-white">{i + 1}</span>
              <p className="mt-2 text-[13px] font-semibold text-ink">{t}</p>
              <p className="mt-0.5 text-xs leading-5 text-ink-muted">{d}</p>
            </li>
          ))}
        </ol>
        {results ? (
          <div className="mt-4 grid gap-2 text-xs text-ink-soft sm:grid-cols-3">
            {(['train', 'validation', 'test'] as const).map((s) => (
              <div key={s} className="rounded-xl bg-canvas p-3">
                <p className="font-medium text-ink capitalize">{s}</p>
                <p className="tabular mt-0.5">{results.split.rows[s].toLocaleString()} rows</p>
                <p className="tabular text-ink-muted">
                  {results.split.periods[s][0].slice(0, 10)} → {results.split.periods[s][1].slice(0, 10)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-xs text-ink-muted">Exact split sizes and periods appear here after the training script has been run.</p>
        )}
      </Card>
    </Section>
  )
}

// ------------------------------------------------------------------ models
function ModelsSection() {
  const colors = useModelColors()
  return (
    <Section id="models" eyebrow="Model architecture" title="Four methods, from simplest to most flexible">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {MODELS.map((m) => (
          <Card key={m.id} className="flex flex-col p-5">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: colors[m.id] }} />
              <p className="text-[14px] font-semibold text-ink">{m.name}</p>
            </div>
            <Badge tone={m.kind === 'baseline' ? 'neutral' : 'mist'} className="mt-2 self-start">
              {m.kind === 'baseline' ? 'Baseline · runs in browser' : 'Machine learning · backend'}
            </Badge>
            <p className="mt-3 text-[13px] leading-5 text-ink-soft">{m.principle}</p>
            <p className="mt-3 text-xs leading-5 text-ink-muted">
              <span className="font-medium text-ink-soft">Why: </span>
              {m.whySelected}
            </p>
            <p className="mt-2 text-xs leading-5 text-ink-muted">
              <span className="font-medium text-ink-soft">Limits: </span>
              {m.limitations}
            </p>
          </Card>
        ))}
      </div>
    </Section>
  )
}

// ------------------------------------------------------------------ results
function ResultsSection({ results, config }: { results: ModelResults | null; config: FeatureConfigId }) {
  const C = useChartTheme()
  const axis = axisPropsFor(C)
  const colors = useModelColors()
  if (!results) {
    return (
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="MAE and RMSE by model" action={<ResultBadge genuine={false} />} />
          <div className="scrollbar-thin overflow-x-auto p-5 pt-2">
            <table className="w-full min-w-[480px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-xs text-ink-muted">
                  <th className="py-2 font-medium">Model</th>
                  <th className="py-2 text-right font-medium">Val MAE</th>
                  <th className="py-2 text-right font-medium">Val RMSE</th>
                  <th className="py-2 text-right font-medium">Test MAE</th>
                  <th className="py-2 text-right font-medium">Test RMSE</th>
                </tr>
              </thead>
              <tbody>
                {MODELS.map((m) => (
                  <tr key={m.id} className="border-b border-line/70 last:border-0">
                    <td className="py-2.5 text-ink">{m.name}</td>
                    {[0, 1, 2, 3].map((i) => (
                      <td key={i} className="py-2.5 text-right text-ink-muted">
                        <span className="rounded bg-canvas px-2 py-0.5 text-[11px] italic">pending</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <ExperimentPlaceholder title="Comparison chart — experiment not run yet" height={260}>
          Run <code className="font-mono">python backend/train_models.py</code>, start the backend and turn on “Use trained models from the backend” in Settings → Data
          sources. Genuine metrics then replace this placeholder automatically.
        </ExperimentPlaceholder>
      </div>
    )
  }

  const rows = MODELS.map((m) => ({
    model: m,
    val: results.metrics.find((x) => x.model === m.id && x.config === config && x.split === 'validation'),
    test: results.metrics.find((x) => x.model === m.id && x.config === config && x.split === 'test'),
  }))
  const base = rows.find((x) => x.model.id === 'persistence')?.val?.mae
  const chart = rows.map((x) => ({ name: x.model.short, id: x.model.id, MAE: x.val?.mae ?? null, RMSE: x.val?.rmse ?? null }))
  const sel = results.selected

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card>
        <CardHeader title="MAE and RMSE by model (°C)" description="Improvement is relative to the persistence baseline on validation MAE." action={<ResultBadge genuine />} />
        <div className="scrollbar-thin overflow-x-auto p-5 pt-2">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted">
                <th className="py-2 font-medium">Model</th>
                <th className="py-2 text-right font-medium">Val MAE</th>
                <th className="py-2 text-right font-medium">Val RMSE</th>
                <th className="py-2 text-right font-medium">vs baseline</th>
                <th className="py-2 text-right font-medium">Test MAE</th>
                <th className="py-2 text-right font-medium">Test RMSE</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {rows.map(({ model, val, test }) => {
                const isSel = sel?.model === model.id && sel?.config === config
                const gain = base && val ? ((base - val.mae) / base) * 100 : null
                return (
                  <tr key={model.id} className={cn('border-b border-line/70 last:border-0', isSel && 'bg-breeze-50/70')}>
                    <td className="py-2.5 text-ink">
                      {model.name}
                      {isSel && <Badge tone="sage" className="ml-2">Selected</Badge>}
                    </td>
                    <td className="py-2.5 text-right">{val ? val.mae.toFixed(3) : '—'}</td>
                    <td className="py-2.5 text-right">{val ? val.rmse.toFixed(3) : '—'}</td>
                    <td className={cn('py-2.5 text-right', gain == null || model.id === 'persistence' ? 'text-ink-muted' : gain > 0 ? 'text-breeze-700' : 'text-clay-700')}>
                      {model.id === 'persistence' || gain == null ? '—' : `${gain > 0 ? '−' : '+'}${Math.abs(gain).toFixed(1)}%`}
                    </td>
                    <td className="py-2.5 text-right">{test ? test.mae.toFixed(3) : '—'}</td>
                    <td className="py-2.5 text-right">{test ? test.rmse.toFixed(3) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-ink-muted">
            {sel ? `Selected overall: ${MODEL_BY_ID[sel.model].name}, ${FEATURE_CONFIGS[sel.config].short} (${sel.criterion}).` : ''} n = {rows[0]?.val?.n?.toLocaleString() ?? '—'} validation and{' '}
            {rows[0]?.test?.n?.toLocaleString() ?? '—'} test pairs.
          </p>
        </div>
      </Card>
      <Card>
        <CardHeader title="Validation error by model" />
        <div className="h-[260px] p-5 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="name" {...axis} />
              <YAxis {...axis} width={52} tickFormatter={(v: number) => v.toFixed(2)} />
              <Tooltip cursor={{ fill: C.grid }} content={<ChartTooltip unit=" °C" formatLabel={(l) => String(l)} />} />
              <Bar dataKey="MAE" name="MAE" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {chart.map((d) => (
                  <Cell key={d.id} fill={colors[d.id]} />
                ))}
              </Bar>
              <Bar dataKey="RMSE" name="RMSE" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {chart.map((d) => (
                  <Cell key={d.id} fill={colors[d.id]} fillOpacity={0.45} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="px-5 pb-4 text-xs text-ink-muted">Solid bars: MAE. Lighter bars: RMSE.</p>
      </Card>
      <ImportanceCard results={results} config={config} />
    </div>
  )
}

function ImportanceCard({ results, config }: { results: ModelResults; config: FeatureConfigId }) {
  const colors = useModelColors()
  const ml = MODELS.filter((m) => m.kind === 'machine-learning')
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Permutation feature importance (validation set)"
        description="Increase in MAE (°C) when one input is randomly shuffled. Larger = the model relies on it more. This measures model reliance, not causation."
        action={<ResultBadge genuine />}
      />
      <div className="grid gap-5 p-5 pt-2 md:grid-cols-3">
        {ml.map((m) => {
          const rows = results.importance.filter((x) => x.model === m.id && x.config === config).sort((a, b) => b.importanceMean - a.importanceMean)
          const max = Math.max(1e-9, ...rows.map((x) => Math.abs(x.importanceMean)))
          return (
            <div key={m.id}>
              <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink">
                <span className="size-2 rounded-full" style={{ background: colors[m.id] }} />
                {m.name}
              </p>
              <ul className="space-y-1.5">
                {rows.map((x) => (
                  <li key={x.feature} className="grid grid-cols-[150px_1fr_48px] items-center gap-2 text-xs">
                    <span className="truncate text-ink-soft" title={x.feature}>
                      {COLUMN_LABEL[x.feature] ?? x.feature}
                    </span>
                    <span className="h-2.5 rounded-full bg-canvas">
                      <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (Math.max(0, x.importanceMean) / max) * 100)}%`, background: colors[m.id] }} />
                    </span>
                    <span className="tabular text-right text-ink-soft">{Math.abs(x.importanceMean) < 0.0005 ? '0.000' : x.importanceMean.toFixed(3)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ error analysis
function ErrorSection({ results, config }: { results: ModelResults | null; config: FeatureConfigId }) {
  const C = useChartTheme()
  const axis = axisPropsFor(C)
  const colors = useModelColors()
  const [model, setModel] = useState<ModelId>(results?.selected?.model ?? 'random-forest')
  const series = results?.predictions.find((p) => p.model === model && p.config === config)
  const m = results?.metrics.find((x) => x.model === model && x.config === config && x.split === 'test')
  const data = useMemo(() => series?.points.map((p) => ({ t: new Date(p.t).getTime(), actual: p.actual, predicted: p.predicted })) ?? [], [series])
  const bins = series?.residualBins.map((b) => ({ ...b, mid: (b.from + b.to) / 2 })) ?? []

  const picker = (
    <Segmented<ModelId>
      ariaLabel="Model"
      size="sm"
      value={model}
      onChange={setModel}
      options={MODELS.map((m) => ({ value: m.id, label: m.short }))}
    />
  )

  if (!results || !series) {
    return (
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <ExperimentPlaceholder title="Actual vs predicted (test set) — not available yet" height={280}>
          A time-series plot of the real T2(t + 60) against each model’s forecast will appear here after training.
        </ExperimentPlaceholder>
        <ExperimentPlaceholder title="Residual distribution — not available yet" height={280}>
          A histogram of prediction errors (predicted − actual) will show whether a model is biased or has large misses.
        </ExperimentPlaceholder>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {picker}
        <ResultBadge genuine />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title={`Actual vs predicted — ${MODEL_BY_ID[model].name}`} description="Test period (sampled for display). Each forecast was made 60 minutes before its timestamp." />
          <div className="h-[280px] p-5 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  {...axis}
                  minTickGap={40}
                  tickFormatter={(v: number) => new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                />
                <YAxis {...axis} width={48} domain={['dataMin - 0.5', 'dataMax + 0.5']} tickFormatter={(v: number) => `${v.toFixed(0)}°`} />
                <Tooltip content={<ChartTooltip unit="°C" />} />
                <Line dataKey="actual" name="Actual T2 (t+60)" stroke={C.series.indoor} strokeWidth={1.6} dot={false} isAnimationActive={false} />
                <Line dataKey="predicted" name="Predicted" stroke={colors[model] === C.series.indoor ? C.series.forecast : colors[model]} strokeWidth={1.6} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="px-5 pb-4">
            <SeriesLegend
              items={[
                { key: 'a', label: 'Actual', color: C.series.indoor },
                { key: 'p', label: 'Predicted', color: colors[model] === C.series.indoor ? C.series.forecast : colors[model], dashed: true },
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Residuals (predicted − actual)" description="Centred on 0 = unbiased. Wide tails = occasional large errors." />
          {m && (
            <div className="tabular grid grid-cols-3 gap-2 px-5 text-xs">
              <span className="rounded-lg bg-canvas p-2">MAE {m.mae.toFixed(3)} °C</span>
              <span className="rounded-lg bg-canvas p-2" title="Mean residual">Bias {m.bias != null ? `${m.bias >= 0 ? '+' : '−'}${Math.abs(m.bias).toFixed(3)} °C` : '—'}</span>
              <span className="rounded-lg bg-canvas p-2" title="90 % of test forecasts were within this error">P90 |err| {m.p90AbsError != null ? `${m.p90AbsError.toFixed(2)} °C` : '—'}</span>
            </div>
          )}
          <div className="h-[280px] p-5 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bins} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap={1}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="mid" type="number" domain={['dataMin', 'dataMax']} {...axis} tickFormatter={(v: number) => v.toFixed(1)} />
                <YAxis {...axis} width={48} />
                <ReferenceLine x={0} stroke={C.refLabel} strokeDasharray="2 3" />
                <Tooltip cursor={{ fill: C.grid }} content={<ChartTooltip unit="" formatLabel={(l) => `${Number(l).toFixed(2)} °C`} />} />
                <Bar dataKey="count" name="Test pairs" fill={colors[model]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ status
function StatusSection({ genuine }: { genuine: boolean }) {
  const items: [string, boolean, string][] = [
    ['Dataset audit (size, period, missing values, duplicates)', true, 'Computed from the CSV'],
    ['Exploratory analysis (distribution, trends, correlation)', true, 'Computed from the CSV'],
    ['Target construction and feature configurations A–D', true, 'Defined in the pipeline'],
    ['Change-target formulation and absolute-target ablation', genuine, genuine ? 'Results loaded from backend' : 'Pending'],
    ['Persistence baseline', true, 'Runs in the browser; evaluated by the training script'],
    ['Training Linear Regression, Random Forest, Gradient Boosting', genuine, genuine ? 'Results loaded from backend' : 'Run backend/train_models.py'],
    ['Validation / test metrics (MAE, RMSE)', genuine, genuine ? 'Results loaded from backend' : 'Pending'],
    ['Permutation importance', genuine, genuine ? 'Results loaded from backend' : 'Pending'],
    ['Validation on Indonesian homes', false, 'Planned — requires local sensor data'],
  ]
  return (
    <Section id="status" eyebrow="Status" title="Completed vs planned">
      <Card className="divide-y divide-line">
        {items.map(([label, done, note]) => (
          <div key={label} className="flex items-center gap-3 px-5 py-3">
            <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', done ? 'bg-breeze-100 text-breeze-700' : 'border border-dashed border-line-strong text-ink-muted')}>
              {done ? <Check className="size-3.5" /> : <CircleDashed className="size-3.5" />}
            </span>
            <span className="flex-1 text-[13px] text-ink">{label}</span>
            <span className={cn('text-xs', done ? 'text-breeze-700' : 'text-ink-muted')}>{done ? 'Completed' : 'Planned'}</span>
            <span className="hidden w-64 text-right text-xs text-ink-muted md:block">{note}</span>
          </div>
        ))}
      </Card>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-ink-muted">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
        The model is trained on a heated Belgian house in winter–spring. Before claiming accuracy for Indonesian homes, it must be re-evaluated on local data.
      </p>
    </Section>
  )
}


// ------------------------------------------------------------------ summary, all configs, ablation
function SummarySection({ results }: { results: ModelResults }) {
  const sel = results.selected
  const test = (model: ModelId, config: FeatureConfigId) => results.metrics.find((x) => x.model === model && x.config === config && x.split === 'test')
  const base = test('persistence', 'indoor')
  const best = sel ? test(sel.model, sel.config) : undefined
  if (!sel || !base || !best) return null
  const gain = ((base.mae - best.mae) / base.mae) * 100
  return (
    <Card className="mb-6 border-breeze-200 p-5">
      <p className="text-[11px] font-semibold tracking-[0.12em] text-breeze-600 uppercase">In plain words</p>
      <p className="mt-2 max-w-4xl text-[15px] leading-7 text-ink">
        On {best.n.toLocaleString()} held-out test forecasts, the selected model ({MODEL_BY_ID[sel.model].name}, Config {CONFIG_LETTER[sel.config]}) was off by{' '}
        <span className="font-semibold">{best.mae.toFixed(2)} °C</span> on average, compared with{' '}
        <span className="font-semibold">{base.mae.toFixed(2)} °C</span> for simply assuming “no change”.{' '}
        {gain > 0 ? `That is ${gain.toFixed(0)} % less error than the baseline.` : `That is not better than the baseline.`}
      </p>
      <p className="mt-2 text-xs leading-5 text-ink-muted">
        The model was chosen on validation data before the test set was used. Test data: {results.split.periods.test[0].slice(0, 10)} →{' '}
        {results.split.periods.test[1].slice(0, 10)}, one house in Belgium. These numbers do not describe accuracy in Indonesian homes.
      </p>
    </Card>
  )
}

function AllConfigsCard({ results, config, onPick }: { results: ModelResults; config: FeatureConfigId; onPick: (c: FeatureConfigId) => void }) {
  const get = (model: ModelId, c: FeatureConfigId) => results.metrics.find((x) => x.model === model && x.config === c && x.split === 'test')
  const base = get('persistence', 'indoor')?.mae
  const sel = results.selected
  return (
    <Card className="mt-4">
      <CardHeader
        title="Test MAE for every model and configuration (°C)"
        description="All 12 trained models next to the baseline. Green = lower error than persistence; red = higher. Click a column to show that configuration above."
        action={<ResultBadge genuine />}
      />
      <div className="scrollbar-thin overflow-x-auto p-5 pt-2">
        <table className="tabular w-full min-w-[620px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-xs text-ink-muted">
              <th className="py-2 text-left font-medium">Model</th>
              {CONFIG_IDS.map((c) => (
                <th key={c} className="py-2 text-right font-medium">
                  <button className={cn('hover:text-ink hover:underline', c === config && 'font-semibold text-ink')} onClick={() => onPick(c)}>
                    {CONFIG_LETTER[c]} · {FEATURE_CONFIGS[c].short}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line/70">
              <td className="py-2.5 text-ink">Persistence baseline</td>
              <td colSpan={4} className="py-2.5 text-right text-ink-soft">
                {base != null ? `${base.toFixed(3)} (same for every configuration)` : '—'}
              </td>
            </tr>
            {MODELS.filter((m) => m.kind === 'machine-learning').map((m) => (
              <tr key={m.id} className="border-b border-line/70 last:border-0">
                <td className="py-2.5 text-ink">{m.name}</td>
                {CONFIG_IDS.map((c) => {
                  const v = get(m.id, c)?.mae
                  const isSel = sel?.model === m.id && sel?.config === c
                  return (
                    <td
                      key={c}
                      className={cn(
                        'py-2.5 text-right',
                        v == null || base == null ? 'text-ink-muted' : v < base ? 'text-breeze-700' : 'text-clay-700',
                        isSel && 'font-semibold',
                        c === config && 'bg-canvas/70',
                      )}
                    >
                      {v != null ? v.toFixed(3) : '—'}
                      {isSel && <span className="ml-1 text-[10px] font-normal text-breeze-700">selected</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs leading-5 text-ink-muted">
          Adding the room&apos;s own last-hour change and the time of day (C, D) helps much more than adding outdoor weather (B). Selection used validation MAE only, so the
          selected model is not necessarily the one with the lowest test error.
        </p>
      </div>
    </Card>
  )
}

function AblationCard({ results }: { results: ModelResults }) {
  const ab = results.ablation ?? []
  const ex = results.extrapolation
  const pairs = ab
    .filter((a) => a.split === 'test')
    .map((a) => ({ a, d: results.metrics.find((m) => m.model === a.model && m.config === a.config && m.split === 'test') }))
  return (
    <Card className="mt-4">
      <CardHeader
        title="Why the models predict the change, not the temperature"
        description="Tree models cannot output values they never saw in training. The test period (May) is warmer than anything in the training period (January–April)."
        action={<ResultBadge genuine />}
      />
      <div className="grid gap-4 p-5 pt-2 lg:grid-cols-[1fr_1fr]">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="tabular w-full min-w-[380px] text-[13px]">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted">
                <th className="py-2 text-left font-medium">Model (config)</th>
                <th className="py-2 text-right font-medium">Test MAE, absolute target</th>
                <th className="py-2 text-right font-medium">Test MAE, change target (used)</th>
              </tr>
            </thead>
            <tbody>
              {pairs.map(({ a, d }) => (
                <tr key={a.model + a.config} className="border-b border-line/70 last:border-0">
                  <td className="py-2 text-ink">
                    {MODEL_BY_ID[a.model].short} ({CONFIG_LETTER[a.config]})
                  </td>
                  <td className="py-2 text-right text-clay-700">{a.mae.toFixed(3)}</td>
                  <td className="py-2 text-right text-breeze-700">{d ? d.mae.toFixed(3) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-2 text-[13px] leading-6 text-ink-soft">
          {ex && (
            <p>
              <span className="font-semibold text-ink">{ex.testRowsAboveTrainMax.toLocaleString()}</span> of {results.split.rows.test.toLocaleString()} test rows have a
              living-room temperature above the warmest training value ({ex.trainMaxT2.toFixed(1)} °C). A forest trained on absolute temperatures can never forecast above
              that value.
            </p>
          )}
          <p>
            Learning the 60-minute change instead, then adding it to the current temperature, lets every model follow a warmer room. For linear regression the two
            formulations are mathematically identical, so it is not listed.
          </p>
          <p className="text-xs text-ink-muted">This also matters in Jakarta, where indoor temperatures of 28–32 °C are far above the Belgian training data.</p>
        </div>
      </div>
    </Card>
  )
}
