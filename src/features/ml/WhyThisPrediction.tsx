import type { ReactNode } from 'react'
import { ArrowUpRight, Check, Gauge, Info, Lightbulb, TriangleAlert } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui'
import { fmtDelta, fmtTemp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ForecastResult, ModelResults } from '@/services/mlService'
import { COLUMN_LABEL, DEMO_FORMULA, FEATURE_CONFIGS, MODEL_BY_ID } from './models'
import { ExperimentPlaceholder, ResultBadge } from './Placeholder'

function Block({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[28px_1fr] gap-x-3">
      <span className="mt-0.5 grid size-7 place-items-center rounded-lg bg-breeze-50 text-breeze-700">{icon}</span>
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
        <div className="mt-1.5 text-[13.5px] leading-6 text-ink-soft">{children}</div>
      </div>
    </div>
  )
}

function directionSentence(r: ForecastResult): string {
  if (r.deltaC == null) return ''
  if (r.method === 'persistence') return 'The baseline always predicts no change, so the forecast equals the current temperature.'
  if (r.deltaC > 0.1) return `The method expects the room to warm by about ${Math.abs(r.deltaC).toFixed(1)} °C over the next hour.`
  if (r.deltaC < -0.1) return `The method expects the room to cool by about ${Math.abs(r.deltaC).toFixed(1)} °C over the next hour.`
  return 'The method expects little change (less than 0.1 °C) over the next hour.'
}

/**
 * "Why this prediction?" — explains a forecast in plain language.
 * Feature importance is only shown when genuine permutation-importance results exist on the backend.
 * Correlation coefficients are deliberately NOT used as importance.
 */
export function WhyThisPrediction({ result, results }: { result: ForecastResult | null; results: ModelResults | null }) {
  if (!result) {
    return (
      <Card>
        <CardHeader title="Why this prediction?" icon={<Lightbulb className="size-4" />} />
        <p className="p-5 text-[13px] text-ink-muted">Generate a forecast to see an explanation.</p>
      </Card>
    )
  }
  const isModel = result.method !== 'demo-formula'
  const info = isModel ? MODEL_BY_ID[result.method as keyof typeof MODEL_BY_ID] : null
  const importance =
    results && info && info.kind === 'machine-learning'
      ? results.importance
          .filter((r) => r.model === result.method && r.config === result.config)
          .sort((a, b) => b.importanceMean - a.importanceMean)
      : []
  const maxImp = Math.max(1e-9, ...importance.map((i) => Math.abs(i.importanceMean)))
  const warnings = result.issues.filter((i) => i.level === 'warning')

  return (
    <Card>
      <CardHeader
        title="Why this prediction?"
        description="A plain-language explanation of how this forecast was produced."
        icon={<Lightbulb className="size-4" />}
      />
      <div className="space-y-6 p-5">
        <Block icon={<Check className="size-4" />} title="1. What the method was given">
          <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {result.featuresUsed.map((f) => (
              <li key={f.label} className="flex justify-between gap-3 border-b border-line/70 py-1 text-[13px]">
                <span className="min-w-0">
                  {f.label}
                  {f.column !== '—' && <span className="ml-1.5 font-mono text-[11px] text-ink-muted">{f.column}</span>}
                </span>
                <span className="tabular shrink-0 font-medium whitespace-nowrap text-ink">{f.value}</span>
              </li>
            ))}
          </ul>
          {result.method !== 'persistence' && result.method !== 'demo-formula' && (
            <p className="mt-2 text-xs text-ink-muted">Feature configuration: {FEATURE_CONFIGS[result.config].label}.</p>
          )}
        </Block>

        <Block icon={<ArrowUpRight className="size-4" />} title="2. What it predicted">
          {result.status === 'ok' ? (
            <>
              <p className="tabular text-ink">
                {fmtTemp(result.currentTempC)} now → <span className="font-semibold text-forecast-700">{fmtTemp(result.predictedTempC)}</span> in 60 minutes ({fmtDelta(result.deltaC)})
              </p>
              <p className="mt-1">{directionSentence(result)}</p>
            </>
          ) : (
            <p>No forecast was produced. {result.message}</p>
          )}
        </Block>

        <Block icon={<Info className="size-4" />} title="3. How the method works">
          {info ? (
            <>
              <p>{info.plainExplanation}</p>
              <p className="mt-1 text-xs text-ink-muted">
                {info.name}: {info.principle}
              </p>
            </>
          ) : (
            <>
              <p>{DEMO_FORMULA.explanation}</p>
              <p className="mt-1 font-mono text-xs text-ink-muted">{DEMO_FORMULA.formula}</p>
            </>
          )}
        </Block>

        <Block icon={<Gauge className="size-4" />} title="4. Which inputs mattered most">
          {result.method === 'persistence' ? (
            <p>The baseline uses only the current indoor temperature, so there is nothing to rank.</p>
          ) : result.method === 'demo-formula' ? (
            <p>The demo formula has fixed, hand-picked weights (0.6 for the recent change, 0.12 for the indoor–outdoor difference). They were not learned from data.</p>
          ) : importance.length ? (
            <div>
              <div className="mb-2 flex items-center gap-2">
                <ResultBadge genuine />
                <span className="text-xs text-ink-muted">Permutation importance on the validation set (increase in MAE when a feature is shuffled)</span>
              </div>
              <ul className="space-y-2">
                {importance.map((r) => (
                  <li key={r.feature} className="grid grid-cols-[150px_1fr_70px] items-center gap-3 text-[13px]">
                    <span className="truncate text-xs text-ink" title={r.feature}>
                      {COLUMN_LABEL[r.feature] ?? r.feature} <span className="font-mono text-[10px] text-ink-muted">{r.feature}</span>
                    </span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-canvas">
                      <span
                        className={cn('block h-full rounded-full', r.importanceMean >= 0 ? 'bg-breeze-500' : 'bg-line-strong')}
                        style={{ width: `${Math.max(2, (Math.abs(r.importanceMean) / maxImp) * 100)}%` }}
                      />
                    </span>
                    <span className="tabular text-right text-xs text-ink-soft">{r.importanceMean >= 0 ? '+' : '−'}{Math.abs(r.importanceMean).toFixed(3)} °C</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-muted">
                This is a global ranking for the whole model, not a breakdown of this single forecast. It shows reliance, not cause and effect. A value near
                zero (or negative) means shuffling that input did not make the model worse.
              </p>
            </div>
          ) : (
            <ExperimentPlaceholder title="Feature importance not available yet">
              Permutation importance appears here after the models are trained with <code className="font-mono">backend/train_models.py</code> and the app is
              connected to the backend. Correlation values are not used as a substitute.
            </ExperimentPlaceholder>
          )}
        </Block>

        <Block icon={<TriangleAlert className="size-4" />} title="5. Limitations to keep in mind">
          <ul className="list-disc space-y-1 pl-4">
            {info && <li>{info.limitations}</li>}
            <li>Training data comes from one house in Belgium (January–May 2016). Indonesian homes are warmer and more humid, so accuracy here is not yet validated.</li>
            {warnings.map((w) => (
              <li key={w.key} className="text-ochre-700">
                {w.message}
              </li>
            ))}
            <li>The forecast covers only the next 60 minutes and does not include window opening, fans or sunlight, which the dataset does not record.</li>
          </ul>
        </Block>
      </div>
    </Card>
  )
}
