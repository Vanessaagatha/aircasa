import { cn } from '@/lib/utils'

/**
 * Landing illustration: a humid Jakarta sky over a row of terraced houses.
 * Light theme is a warm afternoon; dark theme turns it into night with lit windows.
 * Pure SVG + Tailwind `dark:` classes, so it follows the theme without JavaScript.
 */

export function HeroSky({ className }: { className?: string }) {
  return (
    <svg className={cn('pointer-events-none', className)} viewBox="0 0 1440 640" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="ac-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="[stop-color:#bfe3f0] dark:[stop-color:#0b1824]" />
          <stop offset="0.55" className="[stop-color:#e4f1ec] dark:[stop-color:#13242a]" />
          <stop offset="1" className="[stop-color:#fde6bd] dark:[stop-color:#1c2b26]" />
        </linearGradient>
        <radialGradient id="ac-glow">
          <stop offset="0" className="[stop-color:#ffd77a] dark:[stop-color:#dfe8f0]" stopOpacity="0.9" />
          <stop offset="1" className="[stop-color:#ffd77a] dark:[stop-color:#dfe8f0]" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1440" height="640" fill="url(#ac-sky)" />

      {/* sun by day, moon by night */}
      <circle cx="1290" cy="130" r="160" fill="url(#ac-glow)" className="opacity-80 dark:opacity-25" />
      <circle cx="1290" cy="130" r="50" className="fill-[#f6b649] dark:fill-[#e9eef2]" />
      <circle cx="1314" cy="114" r="44" className="fill-transparent dark:fill-[#0f1e27]" />

      {/* stars (night only) */}
      <g className="opacity-0 dark:opacity-100">
        {STARS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#e9eef2" opacity={0.35 + (i % 3) * 0.2} />
        ))}
      </g>

      {/* clouds drift slowly; prefers-reduced-motion stops them */}
      <g className="animate-[ac-drift_22s_ease-in-out_infinite_alternate] fill-white opacity-90 dark:fill-[#1f3340] dark:opacity-70">
        <Cloud x={70} y={110} s={0.95} />
        <Cloud x={1120} y={60} s={0.75} />
      </g>
      <g className="animate-[ac-drift_30s_ease-in-out_infinite_alternate-reverse] fill-white opacity-75 dark:fill-[#1f3340] dark:opacity-60">
        <Cloud x={560} y={64} s={0.55} />
        <Cloud x={1380} y={330} s={0.85} />
      </g>
    </svg>
  )
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="20" rx="78" ry="26" />
      <circle cx="-28" cy="8" r="30" />
      <circle cx="12" cy="-4" r="38" />
      <circle cx="48" cy="12" r="26" />
    </g>
  )
}

const STARS: [number, number, number][] = [
  [80, 60, 1.6], [210, 190, 1.2], [330, 40, 1.4], [470, 300, 1], [760, 80, 1.5], [860, 220, 1.1], [1040, 160, 1.6],
  [1150, 40, 1.2], [1300, 120, 1.4], [1390, 280, 1], [930, 330, 1.2], [140, 330, 1.1], [690, 360, 1],
]

// --------------------------------------------------------------------------- skyline

/** Wall, roof and window colours; listed as full class strings so Tailwind keeps them. */
const WALLS = [
  'fill-[#f7f3ea] dark:fill-[#1a2621]',
  'fill-[#e3efe6] dark:fill-[#17231f]',
  'fill-[#fbeed5] dark:fill-[#1d2822]',
  'fill-[#e2eff3] dark:fill-[#18242a]',
  'fill-[#f5e4dc] dark:fill-[#1f2522]',
]
const ROOFS = [
  'fill-[#c7714f] dark:fill-[#0d1511]',
  'fill-[#3d7a52] dark:fill-[#0d1511]',
  'fill-[#d39b3a] dark:fill-[#0d1511]',
  'fill-[#2a8a7b] dark:fill-[#0d1511]',
  'fill-[#7a5fb0] dark:fill-[#0d1511]',
]
const WINDOW_DAY = 'fill-[#9fcfdc]'
const WINDOW_LIT = 'dark:fill-[#f5c76a]'
const WINDOW_OFF = 'dark:fill-[#25352e]'

interface House {
  x: number
  w: number
  h: number
  wall: number
  roof: number
  flat: boolean
}

/** Deterministic row of terraced houses across a 1440-wide strip. */
function buildRow(): House[] {
  const out: House[] = []
  let x = -10
  let seed = 7
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  while (x < 1450) {
    const w = 78 + Math.round(rnd() * 56)
    out.push({ x, w, h: 70 + Math.round(rnd() * 60), wall: out.length % WALLS.length, roof: Math.floor(rnd() * ROOFS.length), flat: rnd() < 0.3 })
    x += w + 6
  }
  return out
}
const ROW = buildRow()
const TREES = [170, 520, 905, 1265]

export function Skyline({ className }: { className?: string }) {
  const base = 200
  return (
    <svg className={cn('pointer-events-none', className)} viewBox="0 0 1440 200" preserveAspectRatio="xMidYMax slice" aria-hidden>
      {TREES.map((t) => (
        <g key={t} className="fill-[#5f9470] dark:fill-[#12201a]">
          <circle cx={t} cy={base - 120} r="34" />
          <circle cx={t + 26} cy={base - 100} r="28" />
          <circle cx={t - 24} cy={base - 98} r="26" />
        </g>
      ))}
      {ROW.map((h, i) => {
        const top = base - h.h
        const cols = Math.max(1, Math.floor((h.w - 20) / 26))
        const rows = h.h > 100 ? 2 : 1
        return (
          <g key={i}>
            <rect x={h.x} y={top} width={h.w} height={h.h} className={WALLS[h.wall]} />
            {h.flat ? (
              <rect x={h.x - 3} y={top - 8} width={h.w + 6} height={10} className={ROOFS[h.roof]} />
            ) : (
              <path d={`M${h.x - 6} ${top + 2} L${h.x + h.w / 2} ${top - 26} L${h.x + h.w + 6} ${top + 2} Z`} className={ROOFS[h.roof]} />
            )}
            {Array.from({ length: rows * cols }, (_, k) => {
              const c = k % cols
              const r = Math.floor(k / cols)
              const lit = (i * 7 + k * 3) % 5 < 2
              return (
                <rect
                  key={k}
                  x={h.x + 12 + c * ((h.w - 24) / cols) + 2}
                  y={top + 14 + r * 40}
                  width={Math.min(18, (h.w - 24) / cols - 4)}
                  height="20"
                  rx="2"
                  className={cn(WINDOW_DAY, lit ? WINDOW_LIT : WINDOW_OFF)}
                />
              )
            })}
          </g>
        )
      })}
      <rect x="0" y={base - 4} width="1440" height="4" className="fill-[#c9d6c4] dark:fill-[#0d1511]" />
    </svg>
  )
}
