import { cn } from '@/lib/utils'

/** AirCasa mark: a house outline with a curved air line running through it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#1e4530" />
      <path d="M8 15.5 16 9l8 6.5V24a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z" fill="none" stroke="#f0f5f1" strokeWidth="2" strokeLinejoin="round" />
      <path d="M5.5 20c3.2-2.2 6.4-2.2 9.4-.4 2.6 1.6 5.4 1.5 7.6-.2" fill="none" stroke="#7fc0b2" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="24.6" cy="18.6" r="1.3" fill="#7fc0b2" />
    </svg>
  )
}

export function Logo({ className, tagline = false }: { className?: string; tagline?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-[-0.01em] text-ink">
          Air<span className="text-breeze-600">Casa</span>
        </span>
        {tagline && <span className="block text-[11px] text-ink-muted">Environmental decision support</span>}
      </span>
    </span>
  )
}
