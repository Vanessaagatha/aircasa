import { Brain, FlaskConical, TriangleAlert } from 'lucide-react'
import { Badge, DemoLabel } from '@/components/ui'
import { fmtTime } from '@/lib/format'
import type { Prediction } from '@/types'

/** Small header badge: what kind of number the room forecast is. */
export function ForecastSourceBadge({ p }: { p: Prediction | null | undefined }) {
  if (!p) return null
  if (p.isDemo) return <DemoLabel>Demo formula</DemoLabel>
  if (p.source === 'trained-model') {
    return p.status === 'ok' ? (
      <Badge tone="sage" icon={<Brain className="size-3" />}>
        Trained ML model
      </Badge>
    ) : (
      <Badge tone="ochre">{p.status === 'model-unavailable' ? 'ML model unavailable' : 'No ML forecast'}</Badge>
    )
  }
  return null
}

/**
 * Where the forecast came from, in plain words: model, selection, accuracy, timing, input source and warnings.
 * Used on the Overview and Recommendations pages so both describe the forecast the same way.
 */
export function ForecastProvenance({ p, compact = false }: { p: Prediction; compact?: boolean }) {
  if (p.isDemo) {
    return (
      <p className="flex gap-1.5 text-[11px] leading-4 text-ochre-700">
        <FlaskConical className="mt-px size-3 shrink-0" />
        <span>
          DEMO FORMULA — NOT A MACHINE LEARNING PREDICTION. Turn on “Use trained models from the backend” in Settings → Data sources to use the trained model.
        </span>
      </p>
    )
  }
  if (p.source !== 'trained-model') return <p className="text-[11px] leading-4 text-ink-muted">Source: {p.modelName}</p>
  if (p.status !== 'ok') {
    return <p className="text-[11px] leading-4 text-ink-muted">No forecast is shown. AirCasa does not substitute the demo formula for a missing trained model.</p>
  }
  const s = p.selection
  const gain = s?.testMaeC != null && s.baselineTestMaeC ? ((s.baselineTestMaeC - s.testMaeC) / s.baselineTestMaeC) * 100 : null
  const warnings = p.warnings ?? []
  return (
    <div className="space-y-1.5 text-[11px] leading-4 text-ink-muted">
      <p>
        <span className="font-medium text-ink-soft">{p.modelName}</span>
        {s && (
          <>
            {' '}
            — {s.fallback ? 'best runnable model' : 'selected on validation data'}
            {s.testMaeC != null && (
              <>
                ; average test error {s.testMaeC.toFixed(2)} °C{gain != null && ` (${gain.toFixed(0)} % below “no change”)`}
              </>
            )}
            .
          </>
        )}
      </p>
      {!compact && (
        <p>
          Generated {fmtTime(p.generatedAt)} for {fmtTime(p.targetTime)} · {p.modelVersion}
        </p>
      )}
      {p.inputsAreDemo && <p className="text-ochre-700">The model is real; its inputs are synthetic demo readings.</p>}
      {warnings.length > 0 && (
        <p className="flex gap-1.5 text-ochre-700" title={warnings.join('\n')}>
          <TriangleAlert className="mt-px size-3 shrink-0" />
          <span>
            {warnings.length} input{warnings.length > 1 ? 's are' : ' is'} outside the training range (Belgian house, Jan–Apr), so this forecast is an extrapolation.
          </span>
        </p>
      )}
    </div>
  )
}
