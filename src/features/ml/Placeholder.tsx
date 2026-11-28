import type { ReactNode } from 'react'
import { CircleDashed } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Clearly labelled placeholder for experiments that have not been run yet.
 * Used wherever a genuine model result would appear, so no result is ever invented.
 */
export function ExperimentPlaceholder({
  title = 'Experiment not completed yet',
  children,
  className,
  height,
}: {
  title?: string
  children?: ReactNode
  className?: string
  height?: number
}) {
  return (
    <div
      className={cn(
        'grid place-items-center rounded-xl border border-dashed border-line-strong bg-[repeating-linear-gradient(135deg,transparent,transparent_10px,var(--color-canvas)_10px,var(--color-canvas)_20px)] p-6 text-center',
        className,
      )}
      style={height ? { minHeight: height } : undefined}
    >
      <div className="max-w-md">
        <span className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
          <CircleDashed className="size-3" /> Placeholder
        </span>
        <p className="text-sm font-semibold text-ink">{title}</p>
        {children && <div className="mt-1 text-[13px] leading-5 text-ink-muted">{children}</div>}
      </div>
    </div>
  )
}

/** Small inline status pill for "genuine result" vs "placeholder". */
export function ResultBadge({ genuine }: { genuine: boolean }) {
  return genuine ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-breeze-200 bg-breeze-50 px-2 py-0.5 text-[11px] font-medium text-breeze-700">
      Experimental result
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted">
      <CircleDashed className="size-3" /> Placeholder
    </span>
  )
}
