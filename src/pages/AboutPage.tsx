import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Box, Calculator, ChartLine, Cpu, Database, Lightbulb, ShieldCheck, TriangleAlert, Users, Wind } from 'lucide-react'
import { Badge, Card, PageHeader } from '@/components/ui'
import { LogoMark } from '@/components/Logo'
import { EDA_SUMMARY as EDA } from '@/data/edaSummary'

const TEAM = ['Vivi Onggo', 'Vanessa Agatha', 'Alvina', 'Janice Adriana Kurnia', 'Kalya Shaina Radhiyya Rusli']

const CONCEPTS: { icon: ReactNode; title: string; kind: string; body: string; to: string }[] = [
  {
    icon: <ChartLine className="size-5" />,
    title: 'Supervised regression',
    kind: 'Machine learning',
    body: 'Linear Regression, Random Forest and Gradient Boosting learn the link between conditions now and the living-room temperature 60 minutes later, and are compared with a persistence baseline.',
    to: '/app/prediction',
  },
  {
    icon: <Activity className="size-5" />,
    title: 'Model evaluation',
    kind: 'Machine learning',
    body: 'Chronological train/validation/test split, MAE and RMSE, model selection on validation data only.',
    to: '/app/analytics',
  },
  {
    icon: <Cpu className="size-5" />,
    title: 'Explainability',
    kind: 'Explainable AI',
    body: 'Permutation importance shows which inputs a trained model relies on. Correlation is shown separately and never presented as importance.',
    to: '/app/analytics',
  },
  {
    icon: <Lightbulb className="size-5" />,
    title: 'Rule-based decision support',
    kind: 'Knowledge-based AI',
    body: 'Transparent if–then rules turn readings, weather and the forecast into prioritised recommendations, each showing its reason and trigger.',
    to: '/app/guidance',
  },
  {
    icon: <Calculator className="size-5" />,
    title: 'Scenario analysis',
    kind: 'Decision support',
    body: 'The What-If simulator re-runs the forecast and rules on values you choose, to explore how sensitive the outputs are.',
    to: '/app/what-if',
  },
  {
    icon: <Box className="size-5" />,
    title: '3D room visualisation',
    kind: 'Interface',
    body: 'An interactive room model shows readings in context. Airflow arrows are illustrative and are not a validated physical simulation.',
    to: '/app/rooms',
  },
]

export default function AboutPage() {
  return (
    <div>
      <PageHeader title="About AirCasa" description="What AirCasa is, how it works and what it cannot do." />

      <Card className="relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-breeze-100/60 blur-3xl" aria-hidden />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
          <LogoMark className="size-16 shrink-0" />
          <div>
            <h2 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-ink">
              Understand your space. Predict your environment. Make smarter decisions.
            </h2>
            <p className="mt-2 max-w-3xl text-[14px] leading-6 text-ink-soft">
              AirCasa is an AI-based environmental decision-support prototype for homes. It brings together room readings, outdoor weather, a 60-minute
              indoor temperature forecast and transparent recommendations, so residents can decide when to ventilate, shade or cool a room.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge tone="sage">PKM-AI 2026</Badge>
              <Badge tone="mist">BINUS University</Badge>
              <Badge tone="neutral">Research prototype</Badge>
            </div>
          </div>
        </div>
      </Card>

      <h3 className="mt-8 mb-3 text-[15px] font-semibold text-ink">AI concepts in AirCasa</h3>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CONCEPTS.map((c) => (
          <Link key={c.title} to={c.to} className="group">
            <Card className="h-full p-5 transition-shadow group-hover:shadow-lift">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-breeze-50 text-breeze-700">{c.icon}</span>
                <div>
                  <p className="text-[14px] font-semibold text-ink">{c.title}</p>
                  <p className="text-[11px] tracking-wide text-ink-muted uppercase">{c.kind}</p>
                </div>
              </div>
              <p className="mt-3 text-[13px] leading-6 text-ink-soft">{c.body}</p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <Database className="size-4 text-breeze-600" /> Data sources
          </p>
          <ul className="mt-3 space-y-3 text-[13px] leading-6 text-ink-soft">
            <li>
              <span className="font-medium text-ink">Training data:</span> {EDA.source} — {EDA.rows.toLocaleString()} readings every {EDA.intervalMinutes} minutes,{' '}
              {EDA.start.slice(0, 10)} to {EDA.end.slice(0, 10)}, from one house in Belgium.
            </li>
            <li>
              <span className="font-medium text-ink">Demo mode:</span> synthetic readings generated in the browser for demonstration. Always labelled, never
              presented as measurements.
            </li>
            <li>
              <span className="font-medium text-ink">API mode:</span> the AirCasa FastAPI backend serves trained models and, once connected, real sensor and
              weather data. API keys stay on the server.
            </li>
          </ul>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <TriangleAlert className="size-4 text-ochre-700" /> Limitations
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[13px] leading-6 text-ink-soft">
            <li>Models are trained on a heated Belgian house (January–May). Indonesian homes are warmer and more humid, so local accuracy is not yet validated.</li>
            <li>The forecast covers one horizon (60 minutes) and one room type (living room). It does not model windows, fans or sunlight.</li>
            <li>
              Airflow and heat views (<Wind className="inline size-3.5" /> Airflow Lab, 3D arrows) are simplified illustrations, not validated physical
              simulations.
            </li>
            <li>Recommendations are rule-based suggestions, not safety or medical advice. AirCasa is not a certified monitoring device.</li>
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <Users className="size-4 text-breeze-600" /> Team
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {TEAM.map((n) => (
              <li key={n} className="rounded-full border border-line bg-canvas px-3 py-1 text-[13px] text-ink-soft">
                {n}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-muted">BINUS University · Program Kreativitas Mahasiswa – Artificial Intelligence (PKM-AI) 2026</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <ShieldCheck className="size-4 text-breeze-600" /> Integrity principles
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13px] leading-6 text-ink-soft">
            <li>Actual data, demo data and model predictions are always labelled separately.</li>
            <li>Model accuracy is shown only from genuine experiment results; otherwise a placeholder is displayed.</li>
            <li>Inputs are validated; values outside the training range are flagged as extrapolation.</li>
          </ul>
        </Card>
      </div>
    </div>
  )
}
