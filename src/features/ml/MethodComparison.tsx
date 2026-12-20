import { useState } from 'react'
import { Scale, TriangleAlert } from 'lucide-react'
import { Badge, Button, Card, CardHeader } from '@/components/ui'
import { useSettings } from '@/context/SettingsContext'
import { fmtDelta, fmtTemp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { compareMethods, type ComparisonRow } from '@/services/mlService'
import { CONFIG_LETTER, FEATURE_CONFIGS, MODEL_BY_ID, type FeatureConfigId, type ForecastInputs } from './models'
import { useModelResults } from './useModelResults'

/**
 * Runs the persistence baseline and all three trained models on the same inputs, side by side,
 * next to each method's measured error on held-out data. Nothing here is estimated in the browser.
 */
export function MethodComparison({ config, inputs, disabled }: { config: FeatureConfigId; inputs: ForecastInputs; disabled?: boolean }) {
  const { settings } = useSettings()
  const results = useModelResults()
  const [rows, setRows] = useState<ComparisonRow[] | null>(null)
  const [ranFor, setRanFor] = useState<FeatureConfigId | null>(null)
  const [running, setRunning] = useState(false)

  const run = async () => {
    setRunning(true)
    try {
      setRows(await compareMethods(settings, config, inputs, results.data ?? null))
      setRanFor(config)
    } finally {
      setRunning(false)
    }
  }

  const bestTest = rows
    ?.filter((r) => r.test)
    .reduce<ComparisonRow | null>((a, r) => (!a || (r.test?.mae ?? Infinity) < (a.test?.mae ?? Infinity) ? r : a), null)

  return (
    <Card>
      <CardHeader
        title="Compare all methods on these inputs"
        description="Same inputs, four methods. The error columns are each method's measured accuracy on held-out data, not a property of this single forecast."
        icon={<Scale className="size-4" />}
        action={
          <Button size="sm" onClick={() => void run()} disabled={running || disabled}>
            {running ? 'Comparing…' : rows ? 'Compare again' : 'Compare'}
          </Button>
        }
      />
      <div className="overflow-x-auto p-5">
        {!rows ? (
          <p className="text-[13px] text-ink-muted">
            Press <span className="font-medium text-ink">Compare</span> to forecast with every method for{' '}
            <span className="font-medium text-ink">Config {CONFIG_LETTER[config]} — {FEATURE_CONFIGS[config].short}</span>.
          </p>
        ) : (
          <>
            <table className="w-full min-w-[560px] text-[13px]">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  <th className="py-2 pr-3 font-medium">Method</th>
                  <th className="py-2 pr-3 text-right font-medium">Forecast (t + 60 min)</th>
                  <th className="py-2 pr-3 text-right font-medium">Change</th>
                  <th className="py-2 pr-3 text-right font-medium">Validation MAE</th>
                  <th className="py-2 text-right font-medium">Test MAE</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const ok = r.result?.status === 'ok'
                  return (
                    <tr key={r.method} className={cn('border-b border-line/70', bestTest?.method === r.method && 'bg-breeze-50/60')}>
                      <td className="py-2.5 pr-3">
                        <span className="font-medium text-ink">{MODEL_BY_ID[r.method].name}</span>
                        {r.method === 'persistence' && <span className="ml-1.5 text-xs text-ink-muted">(baseline)</span>}
                        {bestTest?.method === r.method && (
                          <Badge tone="sage" className="ml-2">
                            lowest test error
                          </Badge>
                        )}
                      </td>
                      <td className="tabular py-2.5 pr-3 text-right font-semibold text-forecast-700">
                        {ok ? fmtTemp(r.result!.predictedTempC) : <span className="text-xs font-normal text-ochre-700">{r.error ? 'Error' : r.result?.status === 'invalid' ? 'Check inputs' : 'Not available'}</span>}
                      </td>
                      <td className="tabular py-2.5 pr-3 text-right">{ok ? fmtDelta(r.result!.deltaC) : '—'}</td>
                      <td className="tabular py-2.5 pr-3 text-right">{r.validation ? `${r.validation.mae.toFixed(3)} °C` : '—'}</td>
                      <td className="tabular py-2.5 text-right">{r.test ? `${r.test.mae.toFixed(3)} °C` : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="mt-3 text-xs leading-5 text-ink-muted">
              Config {ranFor ? CONFIG_LETTER[ranFor] : ''}. Errors come from <code className="font-mono">model_results.json</code> (UCI dataset, Belgium, Jan–May 2016).{' '}
              {!results.data && 'No results file is loaded, so the error columns are empty. '}
              {rows.some((r) => r.result?.warnings.length || r.result?.issues.some((i) => i.level === 'warning')) && (
                <span className="inline-flex items-center gap-1 text-ochre-700">
                  <TriangleAlert className="size-3" /> Some inputs are outside the training range, so model forecasts are extrapolations.
                </span>
              )}
            </p>
          </>
        )}
      </div>
    </Card>
  )
}
