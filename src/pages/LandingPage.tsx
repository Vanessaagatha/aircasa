import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  Wind,
  Ban,
  Box,
  Building2,
  ChartLine,
  CloudSun,
  Droplets,
  FlaskConical,
  Lightbulb,
  Menu,
  Moon,
  Thermometer,
  Wallet,
  X,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui'
import { LazyRoomViewer } from '@/features/rooms/LazyRoomViewer'
import { demoRooms } from '@/data/demoRooms'

// the hero shows a furnished bedroom; only ceiling-mounted appliances are drawn so they do not collide with furniture
const heroRoom = { ...demoRooms[0], appliances: (demoRooms[0].appliances ?? []).filter((a) => a.type === 'ceiling-fan' || a.type === 'lighting') }

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#how', label: 'How it works' },
  { href: '#who', label: 'Who it’s for' },
  { href: '#limits', label: 'Limitations' },
]

const FEATURES = [
  { icon: Box, title: 'Your room in 3D', body: 'Built from a tape measure.' },
  { icon: CloudSun, title: 'Inside and outside', body: 'Temperature, humidity, weather and PM2.5.' },
  { icon: ChartLine, title: '60-minute forecast', body: 'Know an hour early if it will warm up.' },
  { icon: Wind, title: 'What-ifs', body: 'Windows open, closed or AC, compared.' },
  { icon: Users, title: 'Decide together', body: 'Share rooms with your household.' },
  { icon: Lightbulb, title: 'Guidance you can check', body: 'Every tip shows its rule and data.' },
]

const STEPS = [
  { title: 'Measure', body: 'Size, windows and direction.' },
  { title: 'Connect', body: 'Room sensor plus local weather.' },
  { title: 'Forecast', body: 'Machine learning predicts the next hour.' },
  { title: 'Decide', body: 'One clear suggestion, with the reason.' },
]

const BENEFITS = [
  { icon: Thermometer, title: 'See heat coming', body: 'Before the evening gets uncomfortable.' },
  { icon: Droplets, title: 'Read humidity', body: 'Why a room feels stuffy.' },
  { icon: Wallet, title: 'Cool deliberately', body: 'Air, shade, fan or AC?' },
  { icon: Moon, title: 'Open windows on time', body: 'Compare inside and outside air.' },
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
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/85 backdrop-blur">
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

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-12 pb-16 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:pt-20 lg:pb-24">
        <div>
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-breeze-200 bg-breeze-50 px-3 py-1 text-[13px] text-breeze-700">
            <Building2 className="size-3.5" /> For first homes in Jakarta and nearby
          </p>
          <h1 className="text-[40px] leading-[1.08] font-semibold tracking-[-0.03em] text-ink sm:text-5xl lg:text-[56px]">
            Know how your room will feel in an hour.
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-7 text-ink-soft">
            Your room in 3D, a 60-minute temperature forecast, and one clear thing to do.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={startTo}>
              <Button variant="primary" size="lg">
                Get started
              </Button>
            </Link>
            <a href="#how">
              <Button size="lg">See how it works</Button>
            </a>
          </div>
          <p className="mt-6 flex items-center gap-2 text-[13px] text-ink-muted">
            <FlaskConical className="size-3.5 text-ochre-500" />
            Prototype · demo data
          </p>
        </div>

        <div className="relative">
          <div className="relative aspect-[5/4] overflow-hidden rounded-[28px] border border-line bg-canvas shadow-lift">
            <LazyRoomViewer room={heroRoom} furnished autoRotate toolbar={false} defaultLabels={false} showCompass showAppliances />
          </div>
          {/* Illustrative readings */}
          <div className="absolute -bottom-5 left-4 flex flex-wrap gap-2 sm:left-6">
            <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
              <p className="text-[11px] text-ink-muted">Indoor now</p>
              <p className="tabular text-xl font-semibold tracking-tight">29.4°C</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
              <p className="text-[11px] text-ink-muted">In 60 minutes</p>
              <p className="tabular text-xl font-semibold tracking-tight text-forecast-700">30.1°C</p>
            </div>
            <div className="hidden rounded-2xl border border-line bg-surface px-4 py-3 shadow-card sm:block">
              <p className="text-[11px] text-ink-muted">Humidity</p>
              <p className="tabular text-xl font-semibold tracking-tight text-mist-700">68%</p>
            </div>
          </div>
          <p className="absolute top-4 left-4 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] text-ink-muted ring-1 ring-line">
            Illustrative values, drag to rotate
          </p>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-[-0.02em]">One room, all in one place</h2>
          </div>
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-breeze-100 text-breeze-700">
                  <f.icon className="size-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-ink-soft">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="text-3xl font-semibold tracking-[-0.02em]">How it works</h2>
        <ol className="mt-12 grid gap-6 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative">
              <div className="flex items-center gap-3">
                <span className="tabular grid size-8 place-items-center rounded-full bg-breeze-800 text-sm font-semibold text-white">{i + 1}</span>
                {i < STEPS.length - 1 && <span className="hidden h-px flex-1 bg-line-strong md:block" />}
              </div>
              <h3 className="mt-4 text-[16px] font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-[14px] leading-6 text-ink-soft">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Who it's for */}
      <section id="who" className="border-y border-line bg-breeze-50">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-[-0.02em]">For first-time homeowners</h2>
            <p className="mt-4 max-w-md text-[15px] leading-7 text-ink-soft">
              Close-packed, hot and humid homes. AirCasa shows how each room behaves through the day.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {BENEFITS.map((b) => (
              <div key={b.title} className="rounded-2xl border border-breeze-200 bg-surface p-5">
                <b.icon className="size-5 text-breeze-700" />
                <h3 className="mt-3 text-[15px] font-semibold">{b.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-6 text-ink-soft">{b.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Limitations */}
      <section id="limits" className="mx-auto max-w-6xl px-5 py-20">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-[-0.02em]">What AirCasa does not do</h2>
            <p className="mt-4 text-[15px] leading-7 text-ink-soft">
              Honest limits of this prototype.
            </p>
          </div>
          <ul className="space-y-3">
            {LIMITS.map((l) => (
              <li key={l} className="flex gap-3 rounded-xl border border-line bg-surface p-4 text-[14px] leading-6 text-ink-soft">
                <Ban className="mt-1 size-4 shrink-0 text-ink-muted" />
                {l}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-5 pb-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] bg-breeze-800 px-8 py-10 text-white sm:flex-row sm:items-center sm:px-12">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.02em]">Start with the room you sleep in</h2>
            <p className="mt-2 max-w-lg text-[15px] leading-6 text-breeze-200">Three demo rooms are ready.</p>
          </div>
          <Link to={startTo}>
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
