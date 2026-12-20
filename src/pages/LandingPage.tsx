import { useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Ban, Box, ChartLine, CloudSun, Droplets, FlaskConical, Lightbulb, Menu, Moon, Thermometer, Users, Wallet, Wind, X } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui'
import { LazyRoomViewer } from '@/features/rooms/LazyRoomViewer'
import { RoomPreview } from '@/features/rooms/RoomPreview'
import heroDay from '@/assets/landing/hero-day.webp'
import heroNight from '@/assets/landing/hero-night.webp'
import whoFor from '@/assets/landing/who-for.webp'
import ctaSunset from '@/assets/landing/cta-sunset.webp'
import { demoRooms } from '@/data/demoRooms'
import { cn } from '@/lib/utils'

// the hero shows a furnished bedroom; only ceiling-mounted appliances are drawn so they do not collide with furniture
const heroRoom = { ...demoRooms[0], appliances: (demoRooms[0].appliances ?? []).filter((a) => a.type === 'ceiling-fan' || a.type === 'lighting') }

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#how', label: 'How it works' },
  { href: '#who', label: 'Who it’s for' },
  { href: '#limits', label: 'Limitations' },
]

const STEPS = [
  { title: 'Measure', body: 'Size, windows and direction.' },
  { title: 'Connect', body: 'Room sensor plus local weather.' },
  { title: 'Forecast', body: 'Machine learning predicts the next hour.' },
  { title: 'Decide', body: 'One clear suggestion, with the reason.' },
]

/** Each benefit wears the colour its topic has inside the app. */
const BENEFITS: { icon: ComponentType<{ className?: string }>; title: string; body: string; tint: string; ink: string }[] = [
  { icon: Thermometer, title: 'See heat coming', body: 'Before the evening gets uncomfortable.', tint: 'bg-clay-100', ink: 'text-clay-700' },
  { icon: Droplets, title: 'Read humidity', body: 'Why a room feels stuffy.', tint: 'bg-mist-100', ink: 'text-mist-700' },
  { icon: Wallet, title: 'Cool deliberately', body: 'Air, shade, fan or AC?', tint: 'bg-ochre-100', ink: 'text-ochre-700' },
  { icon: Moon, title: 'Open windows on time', body: 'Compare inside and outside air.', tint: 'bg-[#e5dcf5] dark:bg-forecast-50', ink: 'text-forecast-700' },
]

const LIMITS = [
  'Airflow arrows are illustrative, not a physics simulation.',
  'Demo mode uses synthetic readings.',
  'Outdoor PM2.5 is a regional estimate, not your indoor air.',
  'It can’t say how many degrees an open window removes.',
  'A household aid, not a fix for city-wide heat.',
]

export default function LandingPage() {
  const [menu, setMenu] = useState(false)
  const { user } = useAuth()
  const startTo = user ? '/app' : '/register'
  return (
    <div className="min-h-screen bg-canvas">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/40 bg-surface/70 backdrop-blur-md dark:border-line/60">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link to="/" aria-label="AirCasa home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-7 md:flex" aria-label="Landing">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="text-sm text-ink-soft hover:text-ink">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            {user ? (
              <Link to="/app" className="hidden sm:block">
                <Button variant="primary" size="sm">
                  Open dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="hidden sm:block">
                  <Button variant="ghost" size="sm">
                    Log in
                  </Button>
                </Link>
                <Link to="/register" className="hidden sm:block">
                  <Button variant="primary" size="sm">
                    Sign up
                  </Button>
                </Link>
              </>
            )}
            <button className="rounded-lg p-2 text-ink-soft hover:bg-breeze-50 md:hidden" onClick={() => setMenu((m) => !m)} aria-label="Toggle menu" aria-expanded={menu}>
              {menu ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="border-t border-line bg-surface px-5 py-3 md:hidden" aria-label="Landing mobile">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenu(false)} className="block py-2 text-sm text-ink-soft">
                {n.label}
              </a>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2">
              {!user && (
                <Link to="/login">
                  <Button className="w-full">Log in</Button>
                </Link>
              )}
              <Link to={user ? '/app' : '/register'} className={user ? 'col-span-2' : ''}>
                <Button variant="primary" className="w-full">
                  {user ? 'Open dashboard' : 'Sign up'}
                </Button>
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* Hero: the rotating 3D room standing in front of the painted street (night street in dark mode) */}
      <section className="relative -mt-16 overflow-hidden">
        <div className="absolute inset-0" aria-hidden>
          <img src={heroDay} alt="" className="size-full object-cover object-[70%_55%] dark:hidden" fetchPriority="high" />
          <img src={heroNight} alt="" className="hidden size-full object-cover object-[70%_55%] dark:block" loading="lazy" />
          {/* soften the picture behind the text: top-down on phones, left-to-right on large screens */}
          <div className="absolute inset-0 bg-gradient-to-b from-canvas via-canvas/85 to-canvas/30 lg:bg-gradient-to-r lg:from-canvas lg:from-20% lg:via-canvas/70 lg:via-45% lg:to-canvas/5" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-28 pb-24 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:pt-36 lg:pb-32">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-surface/85 px-3 py-1 text-[13px] font-medium text-breeze-700 shadow-card backdrop-blur">
              <span className="size-2 rounded-full bg-[#f6b649]" aria-hidden />
              For first homes in Jakarta and nearby
            </p>
            <h1 className="text-[42px] leading-[1.04] font-bold tracking-[-0.035em] text-ink sm:text-[54px] lg:text-[64px]">Know how your room will feel in an hour.</h1>
            <p className="mt-5 max-w-md text-[18px] leading-7 text-ink-soft">Your room in 3D, a 60-minute temperature forecast, and one clear thing to do.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={startTo}>
                <Button variant="primary" size="lg">
                  Get started
                </Button>
              </Link>
              <a href="#how">
                <Button size="lg" className="bg-surface/85 backdrop-blur">
                  See how it works
                </Button>
              </a>
            </div>
            <p className="mt-6 flex items-center gap-2 text-[13px] text-ink-soft">
              <FlaskConical className="size-3.5 text-ochre-500" />
              Prototype running on demo data
            </p>
          </div>

          <div className="relative">
            <div className="relative aspect-[5/4] overflow-hidden rounded-[32px] border border-white/70 bg-surface/45 shadow-lift backdrop-blur-[3px] dark:border-line dark:bg-canvas/55">
              <LazyRoomViewer room={heroRoom} furnished autoRotate toolbar={false} defaultLabels={false} showCompass showAppliances transparent />
              <p className="absolute top-4 left-4 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] text-ink-muted ring-1 ring-line">Illustrative values, drag to rotate</p>
            </div>
            {/* Illustrative readings, in the app's own colours */}
            <div className="absolute -bottom-6 left-4 flex flex-wrap gap-2 sm:left-6">
              <Reading label="Indoor now" value="29.4°C" className="bg-breeze-50 text-breeze-700" />
              <Reading label="In 60 minutes" value="30.1°C" className="bg-forecast-50 text-forecast-700" />
              <Reading label="Humidity" value="68%" className="hidden bg-mist-50 text-mist-700 sm:block" />
            </div>
          </div>
        </div>
      </section>

      {/* Features: a bento whose colours match the app's data colours */}
      <section id="features" className="bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">One room, all in one place</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Tile className="bg-breeze-100 sm:col-span-2 lg:row-span-2" icon={Box} ink="text-breeze-700" title="Your room in 3D" body="Built from a tape measure: size, windows, doors and which way it faces.">
              <div className="mt-4 grid grid-cols-3 gap-3">
                {demoRooms.map((r) => (
                  <div key={r.id} className="rounded-2xl bg-surface/80 p-2">
                    <RoomPreview room={r} className="h-24 w-full sm:h-44" />
                    <p className="mt-1 truncate text-center text-[12px] font-medium text-ink-soft">{r.name}</p>
                  </div>
                ))}
              </div>
            </Tile>
            <Tile className="bg-[#e5dcf5] dark:bg-forecast-50" icon={ChartLine} ink="text-forecast-700" title="60-minute forecast" body="Know an hour early if it will warm up.">
              <svg viewBox="0 0 200 56" className="mt-4 h-14 w-full" aria-hidden>
                <path d="M4 40 C 30 38, 46 30, 70 32 S 110 22, 136 20" fill="none" className="stroke-forecast-500" strokeWidth="3" strokeLinecap="round" />
                <line x1="136" y1="20" x2="186" y2="12" className="stroke-forecast-500" strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round" opacity="0.6" />
                <circle cx="186" cy="12" r="6" className="fill-forecast-500" />
              </svg>
            </Tile>
            <Tile className="bg-mist-100" icon={CloudSun} ink="text-mist-700" title="Inside and outside" body="Temperature, humidity, weather and PM2.5, side by side." />
            <Tile className="bg-ochre-100" icon={Wind} ink="text-ochre-700" title="What-ifs" body="Windows open, closed or AC, compared." />
            <Tile className="bg-clay-100" icon={Users} ink="text-clay-700" title="Decide together" body="Share rooms with your household.">
              <div className="mt-4 flex -space-x-2">
                {[
                  ['R', '#c7714f'],
                  ['B', '#3d7a52'],
                  ['S', '#7a5fb0'],
                ].map(([l, c]) => (
                  <span key={l} className="grid size-9 place-items-center rounded-full text-[13px] font-semibold text-white ring-2 ring-clay-100" style={{ background: c }}>
                    {l}
                  </span>
                ))}
              </div>
            </Tile>
            <div className="rounded-[28px] bg-[#255437] p-6 text-white dark:bg-breeze-800">
              <span className="grid size-11 place-items-center rounded-2xl bg-white/15">
                <Lightbulb className="size-5" />
              </span>
              <h3 className="mt-4 text-[18px] font-semibold">Guidance you can check</h3>
              <p className="mt-1.5 text-[14px] leading-6 text-white/80">Every tip shows its rule and the data behind it.</p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works: a real sequence, so the steps are numbered */}
      <section id="how" className="bg-[#1e4530] text-white dark:bg-[#10261b]">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">How it works</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-4 md:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <div className="flex items-center gap-3">
                  <span className="tabular grid size-11 place-items-center rounded-full bg-[#f6b649] text-[17px] font-bold text-[#1e4530]">{i + 1}</span>
                  {i < STEPS.length - 1 && <span className="hidden h-0.5 flex-1 rounded bg-[repeating-linear-gradient(90deg,rgb(246_182_73/0.6)_0_6px,transparent_6px_12px)] md:block" />}
                </div>
                <h3 className="mt-4 text-[18px] font-semibold">{s.title}</h3>
                <p className="mt-1 text-[14px] leading-6 text-white/75">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Who it's for */}
      <section id="who" className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-14">
        <img src={whoFor} alt="A young couple in their new home on a hot afternoon, one opening the window" loading="lazy" className="aspect-[4/5] w-full rounded-[32px] object-cover shadow-lift" />
        <div>
          <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">For first-time homeowners</h2>
          <p className="mt-4 max-w-md text-[16px] leading-7 text-ink-soft">Close-packed, hot and humid homes. AirCasa shows how each room behaves through the day.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {BENEFITS.map((b) => (
              <div key={b.title} className={cn('rounded-[24px] p-5', b.tint)}>
                <span className={cn('grid size-10 place-items-center rounded-xl bg-surface/80', b.ink)}>
                  <b.icon className="size-5" />
                </span>
                <h3 className="mt-4 text-[16px] font-semibold">{b.title}</h3>
                <p className="mt-1 text-[14px] leading-6 text-ink-soft">{b.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Limitations */}
      <section id="limits" className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-3xl font-bold tracking-[-0.025em] sm:text-4xl">What AirCasa does not do</h2>
            <p className="mt-4 text-[16px] leading-7 text-ink-soft">Honest limits of this prototype.</p>
          </div>
          <ul className="space-y-3">
            {LIMITS.map((l) => (
              <li key={l} className="flex gap-3 rounded-2xl border border-line bg-canvas p-4 text-[14px] leading-6 text-ink-soft">
                <Ban className="mt-1 size-4 shrink-0 text-ink-muted" />
                {l}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA: the neighbourhood at sunset */}
      <section className="mx-auto max-w-6xl px-5 pb-20">
        <div className="relative isolate overflow-hidden rounded-[32px] px-8 py-14 text-white sm:px-12 sm:py-20">
          <img src={ctaSunset} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover object-right" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#163626]/85 via-[#163626]/45 to-transparent" aria-hidden />
          <h2 className="max-w-md text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Start with the room you sleep in</h2>
          <p className="mt-2 max-w-lg text-[16px] leading-6 text-white/85">Three demo rooms are ready.</p>
          <Link to={startTo} className="mt-7 inline-block">
            <Button size="lg" className="border-transparent bg-white text-[#1e4530] hover:bg-[#f0f5f1]">
              Get started
            </Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-[13px] text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <p>Computer Science – Artificial Intelligence project, BINUS University. Prototype, not a certified device.</p>
        </div>
      </footer>
    </div>
  )
}

function Reading({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn('rounded-2xl px-4 py-3 shadow-lift ring-2 ring-white/80 dark:ring-line', className)}>
      <p className="text-[11px] font-medium opacity-80">{label}</p>
      <p className="tabular text-xl font-bold tracking-tight">{value}</p>
    </div>
  )
}

function Tile({
  icon: Icon,
  title,
  body,
  ink,
  className,
  children,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  body: string
  ink: string
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={cn('rounded-[28px] p-6', className)}>
      <span className={cn('grid size-11 place-items-center rounded-2xl bg-surface/80', ink)}>
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 text-[18px] font-semibold">{title}</h3>
      <p className="mt-1.5 text-[14px] leading-6 text-ink-soft">{body}</p>
      {children}
    </div>
  )
}
