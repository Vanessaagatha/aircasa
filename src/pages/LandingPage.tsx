import { useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Ban, Box, ChartLine, CloudSun, Lightbulb, Menu, Users, Wind, X } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { useAuth } from '@/context/AuthContext'
import { LazyRoomViewer } from '@/features/rooms/LazyRoomViewer'
import { RoomPreview } from '@/features/rooms/RoomPreview'
import { AirflowField } from '@/features/landing/AirflowField'
import { THERMAL, THERMAL_RAMP_CSS as RAMP_CSS } from '@/lib/thermal'
import { Hud, ThermalScale } from '@/components/Thermal'
import { useGlide } from '@/lib/useGlide'
import { demoRooms } from '@/data/demoRooms'
import { cn } from '@/lib/utils'

/**
 * Landing page, always dark: "air made visible". A live airflow field, the 3D room floating in it,
 * and a thermal colour ramp (cool → hot) used as the one accent throughout.
 * Interactive: the air swirls around the pointer, and the "try it" control changes the forecast, the scale and the air.
 */

// the hero shows a furnished bedroom; only ceiling-mounted appliances are drawn so they do not collide with furniture
const heroRoom = { ...demoRooms[0], appliances: (demoRooms[0].appliances ?? []).filter((a) => a.type === 'ceiling-fan' || a.type === 'lighting') }

const BG = '#0e1411'

/** Illustrative outcomes for the hero's "try it" control (not model output). */
type Mode = 'closed' | 'open' | 'ac'
const MODES: Record<Mode, { label: string; next: number; warmth: number; speed: number; note: string }> = {
  closed: { label: 'Keep closed', next: 30.1, warmth: 0.75, speed: 0.8, note: 'Heat builds up through the afternoon.' },
  open: { label: 'Open windows', next: 28.9, warmth: 0.42, speed: 1.7, note: 'Outside is cooler, so fresh air brings it down.' },
  ac: { label: 'Turn on AC', next: 26.2, warmth: 0.08, speed: 0.55, note: 'Coolest, but uses the most electricity.' },
}
const MODE_KEYS = Object.keys(MODES) as Mode[]

function ModeSwitch({ mode, onChange, className }: { mode: Mode; onChange: (m: Mode) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="Try a what-if" className={cn('inline-flex rounded-full bg-white/[0.06] p-1 text-[13px] ring-1 ring-white/10 backdrop-blur', className)}>
      {MODE_KEYS.map((k) => (
        <button
          key={k}
          role="radio"
          aria-checked={mode === k}
          onClick={() => onChange(k)}
          className={cn('rounded-full px-3.5 py-1.5 transition-colors', mode === k ? 'bg-white font-medium text-[#0e1411]' : 'text-white/65 hover:text-white')}
        >
          {MODES[k].label}
        </button>
      ))}
    </div>
  )
}

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#how', label: 'How it works' },
  { href: '#who', label: 'Who it’s for' },
  { href: '#limits', label: 'Limitations' },
]

const STEPS = [
  { title: 'Measure', body: 'Size, windows and the direction the room faces.' },
  { title: 'Connect', body: 'A room sensor plus local weather.' },
  { title: 'Forecast', body: 'Machine learning predicts the next hour.' },
  { title: 'Decide', body: 'One clear suggestion, with the reason.' },
]

const BENEFITS = ['See heat coming before the evening', 'Understand why a room feels stuffy', 'Choose between air, shade, fan or AC', 'Open windows at the right time']

const LIMITS = [
  'Airflow arrows are illustrative, not a physics simulation.',
  'Demo mode uses synthetic readings.',
  'Outdoor PM2.5 is a regional estimate, not your indoor air.',
  'It can’t say how many degrees an open window removes.',
  'A household aid, not a fix for city-wide heat.',
]

function PrimaryButton({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-12 items-center rounded-full bg-[#e8f1ee] px-6 text-[15px] font-semibold text-[#0e1411] shadow-[0_0_0_1px_rgba(255,255,255,0.2),0_8px_30px_-6px_rgba(90,209,230,0.55)] transition-transform hover:-translate-y-0.5">
      {children}
    </span>
  )
}

function GhostButton({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-12 items-center rounded-full px-6 text-[15px] font-medium text-white/85 ring-1 ring-white/20 backdrop-blur transition-colors hover:bg-white/5 hover:text-white">
      {children}
    </span>
  )
}

export default function LandingPage() {
  const [menu, setMenu] = useState(false)
  const [mode, setMode] = useState<Mode>('closed')
  const m = MODES[mode]
  const next = useGlide(m.next)
  const { user } = useAuth()
  const startTo = user ? '/app' : '/register'

  return (
    <div className="dark min-h-screen bg-canvas text-ink selection:bg-[#5ad1e6]/30">
      {/* Navigation */}
      <header className="fixed inset-x-0 top-0 z-40 px-3 sm:px-5">
        <div className="mx-auto mt-3 flex h-14 max-w-6xl items-center justify-between rounded-full border border-white/10 bg-[#0e1411]/60 px-3 pl-4 backdrop-blur-xl">
          <Link to="/" aria-label="AirCasa home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-7 md:flex" aria-label="Landing">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="text-sm text-white/65 transition-colors hover:text-white">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-1.5">
            {user ? (
              <Link to="/app" className="hidden rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/15 hover:bg-white/15 sm:block">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="hidden rounded-full px-4 py-2 text-sm text-white/75 hover:text-white sm:block">
                  Log in
                </Link>
                <Link to="/register" className="hidden rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/15 hover:bg-white/15 sm:block">
                  Sign up
                </Link>
              </>
            )}
            <button className="rounded-full p-2 text-white/75 hover:bg-white/10 md:hidden" onClick={() => setMenu((m) => !m)} aria-label="Toggle menu" aria-expanded={menu}>
              {menu ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="mx-auto mt-2 max-w-6xl rounded-3xl border border-white/10 bg-[#0e1411]/95 p-4 backdrop-blur-xl md:hidden" aria-label="Landing mobile">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenu(false)} className="block py-2 text-sm text-white/75">
                {n.label}
              </a>
            ))}
            <div className="mt-3 flex gap-2">
              {!user && (
                <Link to="/login" className="flex-1 rounded-full py-2 text-center text-sm text-white ring-1 ring-white/20">
                  Log in
                </Link>
              )}
              <Link to={user ? '/app' : '/register'} className="flex-1 rounded-full bg-white py-2 text-center text-sm font-semibold text-[#0e1411]">
                {user ? 'Open dashboard' : 'Sign up'}
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <AirflowField className="absolute inset-0 -z-20 size-full" bg={BG} warmth={m.warmth} speed={m.speed} interactive />
        {/* keep the text side calm, let the air glow around the room */}
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(14,20,17,0.85)_0%,rgba(14,20,17,0.4)_50%,rgba(14,20,17,0.85)_100%)] lg:bg-[linear-gradient(90deg,rgba(14,20,17,0.9)_0%,rgba(14,20,17,0.45)_40%,transparent_65%,rgba(14,20,17,0.3)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-b from-transparent to-[#0e1411]" />
        <div className="mx-auto grid min-h-[min(900px,100svh)] max-w-6xl items-center gap-10 px-5 pt-28 pb-16 lg:grid-cols-[1fr_1.05fr] lg:gap-8">
          <div>
            <p className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-[13px] text-white/75 backdrop-blur">
              <span className="relative flex size-2">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#7fd6a4] opacity-60 motion-reduce:animate-none" />
                <span className="relative size-2 rounded-full bg-[#7fd6a4]" />
              </span>
              Indoor climate forecasting for Jakarta homes
            </p>
            <h1 className="text-[44px] leading-[0.98] font-semibold tracking-[-0.045em] text-white sm:text-[62px] lg:text-[76px]">Know how your room will feel in an hour.</h1>
            <p className="mt-6 max-w-md text-[18px] leading-7 text-white/65">A 3D model of your room, a machine-learning forecast for the next 60 minutes, and one clear thing to do about it.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to={startTo}>
                <PrimaryButton>Get started</PrimaryButton>
              </Link>
              <a href="#how">
                <GhostButton>See how it works</GhostButton>
              </a>
            </div>
          </div>

          {/* The room, floating in the air */}
          <div className="relative mx-auto w-full max-w-[560px]">
            <div className="absolute inset-[12%] -z-10 rounded-full bg-[radial-gradient(circle,rgba(90,209,230,0.22),rgba(246,182,73,0.10)_55%,transparent_72%)] blur-2xl" aria-hidden />
            <div className="relative aspect-square">
              <LazyRoomViewer room={heroRoom} furnished autoRotate toolbar={false} defaultLabels={false} showCompass={false} showAppliances transparent forceTheme="dark" />
              <Hud className="pointer-events-none absolute top-[6%] left-0" label="Indoor now" value="29.4" tone={THERMAL[1]} />
              <Hud className="pointer-events-none absolute right-0 bottom-[6%]" label="In 60 minutes" value={next.toFixed(1)} tone={next < 27.5 ? THERMAL[0] : next < 29.5 ? THERMAL[1] : THERMAL[2]} />
            </div>
            <ThermalScale now={29.4} next={next} caption="Illustrative values" className="mx-auto mt-2 w-[86%]" />
            <div className="mt-6 flex flex-col items-center gap-2 text-center">
              <ModeSwitch mode={mode} onChange={setMode} />
              <p className="text-[13px] text-white/55" aria-live="polite">
                {m.note}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Measured facts about the model */}
      <section className="border-y border-white/10 bg-white/[0.02]">
        <dl className="mx-auto grid max-w-6xl gap-8 px-5 pt-10 pb-6 sm:grid-cols-3">
          <Fact value="60 min" label="Forecast horizon, updated with every new reading" />
          <Fact value="0.26 °C" label="Average error of the selected model on held-out test data" />
          <Fact value="27%" label="Less error than assuming the temperature stays the same" />
        </dl>
        <p className="mx-auto max-w-6xl px-5 pb-8 text-[12px] text-white/40">Measured on the public UCI Appliances Energy dataset (a house in Belgium). Accuracy in Jakarta homes is not yet known.</p>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <h2 className="max-w-2xl text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-white sm:text-[46px]">Everything about one room, in one place.</h2>
        <div className="mt-12 grid gap-px overflow-hidden rounded-[28px] border border-white/10 bg-white/10 md:grid-cols-2 lg:grid-cols-3">
          <Feature icon={Box} title="Your room in 3D" body="Built from a tape measure: size, windows, doors and orientation.">
            <div className="grid w-full grid-cols-3 gap-2">
              {demoRooms.map((r) => (
                <RoomPreview key={r.id} room={r} forceTheme="dark" className="h-20 w-full" />
              ))}
            </div>
          </Feature>
          <Feature icon={ChartLine} title="60-minute forecast" body="Know an hour early if the room will warm up.">
            <svg viewBox="0 0 240 80" className="h-20 w-full" aria-hidden>
              <defs>
                <linearGradient id="lp-spark" x1="0" x2="1">
                  <stop offset="0" stopColor={THERMAL[0]} />
                  <stop offset="1" stopColor={THERMAL[2]} />
                </linearGradient>
              </defs>
              <path d="M4 60 C 30 58, 50 50, 80 52 S 130 40, 160 36" fill="none" stroke="url(#lp-spark)" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="160" y1="8" x2="160" y2="76" stroke="rgba(255,255,255,0.25)" strokeDasharray="2 4" />
              <circle cx="226" cy="22" r="11" fill={THERMAL[2]} opacity="0.18" />
              <circle cx="226" cy="22" r="5" fill={THERMAL[2]} />
            </svg>
          </Feature>
          <Feature icon={CloudSun} title="Inside and outside" body="Temperature, humidity, weather and PM2.5, side by side.">
            <div className="flex items-end gap-6">
              <Mini label="Inside" value="29.4°" color={THERMAL[2]} />
              <Mini label="Outside" value="27.8°" color={THERMAL[0]} />
              <Mini label="Humidity" value="68%" color={THERMAL[1]} />
            </div>
          </Feature>
          <Feature icon={Wind} title="What-ifs" body="Compare windows open, closed or AC on. Try it.">
            <div className="flex w-full flex-col items-start gap-3">
              <ModeSwitch mode={mode} onChange={setMode} />
              <p className="tabular text-[13px] text-white/55">
                In 60 minutes: <span className="text-[17px] font-semibold text-white">{next.toFixed(1)} °C</span>
              </p>
            </div>
          </Feature>
          <Feature icon={Lightbulb} title="Guidance you can check" body="Every suggestion shows the rule that produced it.">
            <p className="w-full rounded-xl bg-white/[0.04] px-3 py-2.5 text-[13px] leading-5 text-white/70 ring-1 ring-white/10">
              Outside is cooler, PM2.5 is fine, no rain soon
              <br />
              <span style={{ color: THERMAL[1] }}>Consider opening the windows</span>
            </p>
          </Feature>
          <Feature icon={Users} title="Decide together" body="Share rooms and comments with your household.">
            <div className="flex -space-x-2">
              {THERMAL.map((c, i) => (
                <span key={c} className="grid size-9 place-items-center rounded-full text-[13px] font-semibold text-[#0e1411] ring-2 ring-[#121a16]" style={{ background: c }}>
                  {'RBSA'[i]}
                </span>
              ))}
            </div>
          </Feature>
        </div>
      </section>

      {/* How it works: a real sequence, so the steps are numbered; the line warms from cool to hot */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <h2 className="text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-white sm:text-[46px]">How it works</h2>
        <div className="relative mt-14">
          <div className="absolute top-[15px] right-0 left-0 hidden h-px md:block" style={{ background: RAMP_CSS }} aria-hidden />
          <ol className="grid gap-10 md:grid-cols-4 md:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative">
                <span className="tabular relative grid size-8 place-items-center rounded-full text-[13px] font-bold text-[#0e1411]" style={{ background: THERMAL[i], boxShadow: `0 0 24px ${THERMAL[i]}66` }}>
                  {i + 1}
                </span>
                <h3 className="mt-5 text-[19px] font-semibold text-white">{s.title}</h3>
                <p className="mt-1.5 text-[15px] leading-6 text-white/60">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Who it's for */}
      <section id="who" className="scroll-mt-20 border-y border-white/10 bg-white/[0.02]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-24 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <h2 className="text-[34px] leading-[1.08] font-semibold tracking-[-0.035em] text-white sm:text-[46px]">Built for first homes in hot, humid, close-packed neighbourhoods.</h2>
          <ul className="space-y-3">
            {BENEFITS.map((b, i) => (
              <li key={b} className="flex items-center gap-3 text-[16px] text-white/75">
                <span className="h-px w-6 shrink-0" style={{ background: THERMAL[i] }} aria-hidden />
                {b}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Limitations */}
      <section id="limits" className="mx-auto grid max-w-6xl scroll-mt-20 gap-10 px-5 py-24 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <h2 className="text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-white sm:text-[46px]">What it does not do</h2>
          <p className="mt-4 text-[16px] text-white/55">Honest limits of this prototype.</p>
        </div>
        <ul className="divide-y divide-white/10 rounded-[24px] border border-white/10">
          {LIMITS.map((l) => (
            <li key={l} className="flex gap-3 px-5 py-4 text-[15px] leading-6 text-white/65">
              <Ban className="mt-1 size-4 shrink-0 text-white/35" />
              {l}
            </li>
          ))}
        </ul>
      </section>

      {/* CTA */}
      <section className="px-5 pb-24">
        <div className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[32px] border border-white/10 px-8 py-20 text-center sm:py-28">
          <AirflowField className="absolute inset-0 -z-20 size-full" bg={BG} density={0.7} interactive />
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_55%_65%_at_50%_50%,rgba(14,20,17,0.88),rgba(14,20,17,0.3)_80%)]" aria-hidden />
          <h2 className="mx-auto max-w-2xl text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-white sm:text-[52px]">Start with the room you sleep in.</h2>
          <p className="mt-4 text-[17px] text-white/60">Three demo rooms are ready to explore.</p>
          <Link to={startTo} className="mt-9 inline-block">
            <PrimaryButton>Get started</PrimaryButton>
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-[13px] text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <p>Computer Science – Artificial Intelligence project, BINUS University. Prototype running on demo data, not a certified device.</p>
        </div>
      </footer>
    </div>
  )
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt className="tabular text-[40px] leading-none font-semibold tracking-[-0.04em] text-white">{value}</dt>
      <dd className="mt-2 max-w-[18rem] text-[14px] leading-5 text-white/55">{label}</dd>
    </div>
  )
}

function Feature({ icon: Icon, title, body, children }: { icon: ComponentType<{ className?: string }>; title: string; body: string; children: ReactNode }) {
  return (
    <div
      className="flex flex-col gap-6 bg-[#121a16] p-7"
      style={{ backgroundImage: 'radial-gradient(320px circle at var(--mx, -400px) var(--my, -400px), rgba(90,209,230,0.09), transparent 65%)' }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
        e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.setProperty('--mx', '-400px')
      }}
    >
      <div className="flex min-h-20 items-center">{children}</div>
      <div>
        <h3 className="flex items-center gap-2 text-[17px] font-semibold text-white">
          <Icon className="size-4 text-white/50" />
          {title}
        </h3>
        <p className="mt-1.5 text-[14px] leading-6 text-white/55">{body}</p>
      </div>
    </div>
  )
}

function Mini({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div>
      <p className="text-[11px] text-white/45">{label}</p>
      <p className="tabular text-[24px] leading-none font-semibold" style={{ color }}>
        {value}
      </p>
    </div>
  )
}
