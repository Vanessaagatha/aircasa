import { THERMAL_RAMP_CSS } from '@/lib/thermal'
import { cn } from '@/lib/utils'

/**
 * Thermal UI shared by the landing page and the app: a temperature scale on the cool → hot ramp,
 * and a floating HUD readout.
 */

/** Where "now" and an optional "in 60 minutes" value sit on a min–max °C thermal scale. */
export function ThermalScale({
  now,
  next,
  min = 24,
  max = 34,
  caption,
  className,
}: {
  now: number | null
  next?: number | null
  min?: number
  max?: number
  caption?: string
  className?: string
}) {
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100))}%`
  return (
    <div className={className}>
      <div className="relative h-1.5 rounded-full" style={{ background: THERMAL_RAMP_CSS }}>
        {now != null && (
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas bg-ink transition-[left] duration-700 ease-out"
            style={{ left: pos(now) }}
            title={`Now ${now.toFixed(1)} °C`}
          />
        )}
        {next != null && (
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-canvas transition-[left] duration-700 ease-out"
            style={{ left: pos(next) }}
            title={`In 60 minutes ${next.toFixed(1)} °C`}
          />
        )}
      </div>
      <div className="tabular mt-2 flex justify-between gap-3 text-[11px] text-ink-muted">
        <span>{min} °C</span>
        {caption && <span className="truncate">{caption}</span>}
        <span>{max} °C</span>
      </div>
    </div>
  )
}

/** Floating glass readout. */
export function Hud({ label, value, unit = '°C', tone, className }: { label: string; value: string; unit?: string; tone: string; className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-white/12 bg-[#0e1411]/70 px-4 py-3 backdrop-blur-md', className)}>
      <p className="flex items-center gap-1.5 text-[11px] text-white/55">
        <span className="size-1.5 rounded-full" style={{ background: tone }} />
        {label}
      </p>
      <p className="tabular mt-0.5 text-[26px] leading-none font-semibold tracking-[-0.02em] text-white">
        {value}
        <span className="text-[15px] text-white/50">{unit}</span>
      </p>
    </div>
  )
}
