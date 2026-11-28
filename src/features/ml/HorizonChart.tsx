import { useMemo } from 'react'
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip, SeriesLegend, axisPropsFor, timeTick, useChartTheme } from '@/components/charts/chartTheme'

export interface HorizonPoint {
  t: number
  value: number | null
}

interface Row {
  t: number
  observed: number | null
  current: number | null
  predicted: number | null
}

/**
 * Historical observations (solid line) and the model's single forecast at t + 60 min (one point).
 * No values are drawn between "now" and the forecast, because the model does not produce them.
 */
export function HorizonChart({
  history,
  now,
  currentTempC,
  predictedTempC,
  observedLabel = 'Observed indoor temperature',
  height = 280,
}: {
  history: HorizonPoint[]
  now: number
  currentTempC: number | null
  predictedTempC: number | null
  observedLabel?: string
  height?: number
}) {
  const C = useChartTheme()
  const axisProps = axisPropsFor(C)
  const target = now + 3_600_000
  const rows = useMemo<Row[]>(() => {
    const r: Row[] = history.filter((h) => h.t < now).map((h) => ({ t: h.t, observed: h.value, current: null, predicted: null }))
    r.push({ t: now, observed: null, current: currentTempC, predicted: null })
    r.push({ t: target, observed: null, current: null, predicted: predictedTempC })
    return r
  }, [history, now, target, currentTempC, predictedTempC])
  const span = rows.length ? (rows[rows.length - 1].t - rows[0].t) / 3_600_000 : 6

  return (
    <div>
      <div className="mb-3">
        <SeriesLegend
          items={[
            { key: 'observed', label: observedLabel, color: C.series.indoor },
            { key: 'current', label: 'Current value (input)', color: C.series.indoor },
            { key: 'predicted', label: 'Predicted at t + 60 min', color: C.series.forecast },
          ]}
        />
      </div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 12, right: 16, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', target + 15 * 60_000]}
              tickFormatter={(v: number) => timeTick(v, span)}
              minTickGap={40}
              {...axisProps}
            />
            <YAxis domain={['dataMin - 0.8', 'dataMax + 0.8']} tickFormatter={(v: number) => `${v.toFixed(0)}°`} width={48} {...axisProps} />
            <Tooltip content={<ChartTooltip unit="°C" />} cursor={{ stroke: C.cursor, strokeWidth: 1 }} />
            <ReferenceLine x={now} stroke={C.refLabel} strokeDasharray="2 3" label={{ value: 'Now (t)', position: 'insideTopLeft', fill: C.refLabel, fontSize: 11 }} />
            <ReferenceLine x={target} stroke={C.series.forecast} strokeOpacity={0.4} strokeDasharray="2 3" label={{ value: 't + 60 min', position: 'insideTopRight', fill: C.refLabel, fontSize: 11 }} />
            <Line type="monotone" dataKey="observed" name="Observed" stroke={C.series.indoor} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
            <Line dataKey="current" name="Current (input)" stroke="none" dot={{ r: 5, fill: C.series.indoor, stroke: C.dotRing, strokeWidth: 2 }} isAnimationActive={false} />
            <Line dataKey="predicted" name="Predicted (t + 60 min)" stroke="none" dot={{ r: 7, fill: C.series.forecast, stroke: C.dotRing, strokeWidth: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
