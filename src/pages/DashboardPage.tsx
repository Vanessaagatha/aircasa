import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Box, Calculator, ChartLine, Droplets, Minus, Plus, RefreshCw, Thermometer, TriangleAlert } from 'lucide-react'
import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button, Card, DemoLabel, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { useRooms } from '@/context/RoomsContext'
import { useSettings } from '@/context/SettingsContext'
import { useCurrentWeather, useHistory, useLatestReading, useLatestReadings } from '@/features/environment/useEnvironment'
import { usePrediction } from '@/features/prediction/usePrediction'
import { useGuidance } from '@/features/guidance/useGuidance'
import { WeatherIcon } from '@/features/environment/WeatherIcon'
import { RoomCard } from '@/features/rooms/RoomCard'
import { RoomPreview } from '@/features/rooms/RoomPreview'
import { ForecastProvenance } from '@/features/prediction/ForecastProvenance'
import { AirflowField } from '@/features/landing/AirflowField'
import { ThermalScale } from '@/components/Thermal'
import { ChartTooltip, axisPropsFor, timeTick, useChartTheme } from '@/components/charts/chartTheme'
import { conditionLabel, fmtDelta, fmtRelative, fmtTemp, pm25Category } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Prediction, Room } from '@/types'

/**
 * Overview: one glance, few words. The big number, where it is heading, the room, and one thing to do.
 * Everything else (provenance, rule details, room geometry) is one click away.
 */
export default function DashboardPage() {
  const { rooms, selectedRoom, selectRoom, addRoom } = useRooms()
  const { settings, refreshData } = useSettings()
  const navigate = useNavigate()
  const readings = useLatestReadings(rooms)
  const demo = settings.dataMode === 'demo'

  const newRoom = () => {
    addRoom()
    navigate('/app/rooms')
  }

  return (
    <div>
      {/* Eyebrow + quick actions */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{selectedRoom ? selectedRoom.name : 'Overview'}</h1>
          {demo && <DemoLabel />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/prediction">
            <Button size="sm" icon={<ChartLine className="size-3.5" />}>
              Forecast
            </Button>
          </Link>
          <Link to="/app/what-if">
            <Button size="sm" icon={<Calculator className="size-3.5" />}>
              What-if
            </Button>
          </Link>
          <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={refreshData} aria-label="Refresh data" />
        </div>
      </div>

      {selectedRoom ? (
        <RoomGlance room={selectedRoom} />
      ) : (
        <Card>
          <EmptyState
            icon={<Box className="size-5" />}
            title="No rooms yet"
            description="Add a room to start."
            action={
              <Button variant="primary" onClick={newRoom}>
                Create your first room
              </Button>
            }
          />
        </Card>
      )}

      {/* Rooms */}
      {rooms.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold tracking-[-0.01em]">Your rooms</h2>
            <Button size="sm" icon={<Plus className="size-3.5" />} onClick={newRoom}>
              Add room
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rooms.map((r) => (
              <RoomCard key={r.id} room={r} reading={readings.data?.[r.id]} selected={r.id === selectedRoom?.id} onSelect={() => selectRoom(r.id)} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function RoomGlance({ room }: { room: Room }) {
  const reading = useLatestReading(room)
  const weather = useCurrentWeather()
  const prediction = usePrediction(room)
  const guidance = useGuidance(room)
  const w = weather.data
  const p = prediction.data
  const indoor = reading.data?.status === 'ok' ? reading.data.temperatureC : null
  const humidity = reading.data?.status === 'ok' ? reading.data.humidityPct : null
  const recs = guidance.result?.recommendations ?? []
  const top = recs[0]
  const pm = pm25Category(w?.pm25 ?? null)
  const dark = useSettings().resolvedTheme === 'dark'
  const predicted = p?.status === 'ok' ? p.predictedTempC : null
  // the air behind the number takes the room's temperature: 24 °C reads cool, 34 °C hot
  const warmth = indoor == null ? 0.5 : Math.min(1, Math.max(0, (indoor - 24) / 10)) * 0.9 + 0.05

  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
      {/* Left: the number and where it is heading. On phones the columns dissolve so the action comes right after the number. */}
      <div className="flex flex-col gap-4 max-lg:contents">
        <Card className="relative isolate overflow-hidden p-6 max-lg:order-1 sm:p-8">
          {dark && (
            <>
              <AirflowField className="absolute inset-0 -z-20 size-full" bg="#131b17" density={0.55} alpha={0.55} warmth={warmth} speed={0.7} interactive />
              <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#131b17_0%,rgba(19,27,23,0.75)_45%,rgba(19,27,23,0.2)_100%)]" aria-hidden />
            </>
          )}
          <p className="text-[13px] text-ink-muted">Indoor now</p>
          {reading.loading ? (
            <Skeleton className="mt-3 h-20 w-56" />
          ) : reading.error ? (
            <div className="mt-3">
              <ErrorState error={reading.error} onRetry={reading.reload} compact />
            </div>
          ) : indoor == null ? (
            <p className="mt-3 text-[15px] text-ink-soft">
              {reading.data ? `Sensor ${reading.data.status}, last seen ${fmtRelative(reading.data.timestamp)}` : 'No reading'}
            </p>
          ) : (
            <p className="tabular mt-1 text-[72px] leading-none font-semibold tracking-[-0.04em] sm:text-[96px]">{fmtTemp(indoor)}</p>
          )}
          <ForecastLine p={p} loading={prediction.loading} />
          {indoor != null && <ThermalScale now={indoor} next={predicted} caption="● now   ○ in 60 min" className="mt-6 max-w-md" />}
        </Card>

        <Card className="flex flex-1 flex-col p-5 max-lg:order-3 sm:p-6">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold">Last 6 hours → next hour</h2>
            <Link to="/app/prediction" className="text-xs font-medium text-breeze-700 hover:underline">
              Details
            </Link>
          </div>
          <TrendChart room={room} p={p} />
          {p && !prediction.loading && <ForecastFootnote p={p} />}
        </Card>
      </div>

      {/* Right: the room and what to do */}
      <div className="flex flex-col gap-4 max-lg:contents">
        <Card className="relative overflow-hidden p-4 max-lg:order-5">
          <RoomPreview room={room} className="mx-auto h-48 w-full sm:h-56" />
          {w?.temperatureC != null && (
            <span className="absolute top-4 left-4 rounded-full border border-line bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-ink-soft backdrop-blur">
              Outdoor {fmtTemp(w.temperatureC)}
            </span>
          )}
          <Link
            to="/app/rooms"
            className="absolute top-4 right-4 rounded-full border border-line bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-breeze-700 backdrop-blur hover:underline"
          >
            Open 3D
          </Link>
        </Card>

        {guidance.loading ? (
          <Skeleton className="h-28 w-full rounded-2xl max-lg:order-2" />
        ) : top ? (
          <Link
            to="/app/guidance"
            className={cn(
              'group block rounded-2xl p-5 shadow-card transition-transform hover:-translate-y-0.5 max-lg:order-2',
              top.severity === 'caution'
                ? 'bg-ochre-500 text-white dark:bg-ochre-500/12 dark:text-ochre-700 dark:ring-1 dark:ring-ochre-500/40 dark:shadow-[0_0_40px_-16px_rgba(246,182,73,0.6)]'
                : 'bg-breeze-700 text-white dark:bg-breeze-600/10 dark:text-breeze-700 dark:ring-1 dark:ring-breeze-600/35 dark:shadow-[0_0_40px_-16px_rgba(127,214,164,0.6)]',
            )}
          >
            <p className="text-[11px] font-semibold tracking-[0.1em] uppercase opacity-80">{top.severity === 'caution' ? 'Caution' : 'Consider'}</p>
            <p className="mt-1 text-[19px] leading-snug font-semibold dark:text-ink">{top.title}</p>
            <p className="mt-1 text-[13px] leading-5 opacity-90">{top.detectedCondition}</p>
            <p className="mt-3 inline-flex items-center gap-1 text-xs font-medium opacity-90">
              {recs.length > 1 ? `${recs.length - 1} more` : 'Why'} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </p>
          </Link>
        ) : (
          <Card className="p-5 max-lg:order-2">
            <p className="text-[11px] font-semibold tracking-[0.1em] text-ink-muted uppercase">All clear</p>
            <p className="mt-1 text-[17px] font-semibold">Nothing to do right now</p>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-4 max-lg:order-4">
          <Tile
            icon={<Droplets className="size-4" />}
            label="Humidity"
            value={humidity != null ? `${Math.round(humidity)}%` : '—'}
            note={humidity == null ? undefined : humidity >= 70 ? 'Humid' : humidity < 40 ? 'Dry' : 'Comfortable'}
            loading={reading.loading}
          />
          <Tile
            icon={w ? <WeatherIcon condition={w.condition} className="size-4" /> : <Thermometer className="size-4" />}
            label="Outdoor"
            value={weather.error ? '—' : fmtTemp(w?.temperatureC)}
            note={w ? `${conditionLabel[w.condition]}${w.pm25 != null ? ` · PM2.5 ${Math.round(w.pm25)}` : ''}` : weather.error ? 'Could not load' : undefined}
            title={w?.pm25 != null ? `PM2.5: ${pm.label} (US EPA 24-h scale, regional estimate)` : undefined}
            loading={weather.loading}
          />
        </div>
      </div>
    </div>
  )
}

function ForecastLine({ p, loading }: { p: Prediction | null | undefined; loading: boolean }) {
  if (loading) return <Skeleton className="mt-4 h-7 w-64" />
  if (!p) return null
  if (p.status !== 'ok' || p.predictedTempC == null) {
    return <p className="mt-4 text-[13px] text-ochre-700">{p.status === 'model-unavailable' ? 'Forecast model unavailable' : 'Not enough data for a forecast'}</p>
  }
  const d = p.deltaC ?? 0
  const Icon = d > 0.1 ? ArrowUpRight : d < -0.1 ? ArrowDownRight : Minus
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px]">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-forecast-50 px-3 py-1 font-medium text-forecast-700">
        <Icon className="size-4" />
        In 60 min: <span className="tabular">{fmtTemp(p.predictedTempC)}</span>
        <span className="tabular opacity-75">({fmtDelta(p.deltaC)})</span>
      </span>
      <span className="text-[13px] text-ink-muted">{p.isDemo ? 'Demo formula' : p.source === 'trained-model' ? shortModel(p) : p.modelName}</span>
    </div>
  )
}

/** "Gradient Boosting Regression - Config D (All inputs)" → "Gradient Boosting · Config D" */
function shortModel(p: Prediction): string {
  const m = p.modelName.match(/^(.*?)(?:\s+Regression)?\s*[-–—·]\s*(Config\s+\w)/i)
  return m ? `${m[1]} · ${m[2]}` : p.modelName
}

/** One quiet line; the full provenance (selection, accuracy, warnings) opens on click. */
function ForecastFootnote({ p }: { p: Prediction }) {
  const warnings = p.warnings?.length ?? 0
  return (
    <details className="group mt-3 text-[12px] text-ink-muted">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 select-none [&::-webkit-details-marker]:hidden">
        <span className="underline decoration-line-strong underline-offset-2 group-open:no-underline">About this forecast</span>
        {p.selection?.testMaeC != null && <span>· avg. error {p.selection.testMaeC.toFixed(2)} °C</span>}
        {(warnings > 0 || p.isDemo) && (
          <span className="inline-flex items-center gap-1 text-ochre-700">
            <TriangleAlert className="size-3" /> {p.isDemo ? 'not ML' : 'extrapolation'}
          </span>
        )}
      </summary>
      <div className="mt-2 rounded-xl bg-canvas p-3">
        <ForecastProvenance p={p} />
      </div>
    </details>
  )
}

interface TrendRow {
  t: number
  observed: number | null
  upcoming: number | null
}

/** Observed indoor temperature for the last 6 h, plus the single forecast point at t + 60 min (no invented line to it). */
function TrendChart({ room, p }: { room: Room; p: Prediction | null | undefined }) {
  const history = useHistory(room, '24h')
  const C = useChartTheme()
  const axis = axisPropsFor(C)
  const rows = useMemo(() => {
    const samples = history.data ?? []
    const last = samples.length ? new Date(samples[samples.length - 1].timestamp).getTime() : 0
    const since = last - 6 * 3_600_000
    const out: TrendRow[] = samples
      .filter((s) => new Date(s.timestamp).getTime() >= since && s.indoorTempC != null)
      .map((s) => ({ t: new Date(s.timestamp).getTime(), observed: s.indoorTempC, upcoming: null }))
    if (p?.status === 'ok' && p.currentTempC != null && p.predictedTempC != null) {
      out.push({ t: new Date(p.generatedAt).getTime(), observed: p.currentTempC, upcoming: null })
      out.push({ t: new Date(p.targetTime).getTime(), observed: null, upcoming: p.predictedTempC })
    }
    return out
  }, [history.data, p])

  if (history.loading) return <Skeleton className="h-48 w-full" />
  if (history.error) return <ErrorState error={history.error} onRetry={history.reload} compact />
  if (rows.length < 2) return <p className="py-10 text-center text-[13px] text-ink-muted">No recent readings</p>

  const now = p ? new Date(p.generatedAt).getTime() : undefined
  return (
    <div className="h-48 min-h-48 flex-1">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 16, right: 16, bottom: 0, left: -16 }}>
          <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(v: number) => timeTick(v, 7)} minTickGap={48} {...axis} />
          <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} tickFormatter={(v: number) => `${v.toFixed(0)}°`} width={44} {...axis} />
          <Tooltip content={<ChartTooltip unit="°C" />} cursor={{ stroke: C.cursor, strokeWidth: 1 }} />
          {now && <ReferenceLine x={now} stroke={C.refLabel} strokeDasharray="2 3" label={{ value: 'Now', position: 'insideBottomLeft', fill: C.refLabel, fontSize: 11 }} />}
          <Line type="monotone" dataKey="observed" name="Indoor" stroke={C.series.indoor} strokeWidth={2.5} dot={false} connectNulls={false} isAnimationActive={false} />
          <Line
            type="linear"
            dataKey="upcoming"
            name="Forecast, +60 min"
            stroke="none"
            dot={{ r: 6, fill: C.series.forecast, stroke: C.dotRing, strokeWidth: 2 }}
            activeDot={{ r: 7, fill: C.series.forecast, stroke: C.dotRing, strokeWidth: 2 }}
            label={{ position: 'top', fill: C.series.forecast, fontSize: 12, fontWeight: 600, formatter: (v: unknown) => (typeof v === 'number' ? `${v.toFixed(1)}°` : '') }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function Tile({ icon, label, value, note, loading, title }: { icon: ReactNode; label: string; value: string; note?: string; loading?: boolean; title?: string }) {
  return (
    <div className="rounded-2xl border border-linen-100 bg-linen-50 p-4 dark:border-line dark:bg-surface" title={title}>
      <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
        {icon}
        {label}
      </p>
      {loading ? <Skeleton className="mt-2 h-8 w-20" /> : <p className="tabular mt-1.5 text-[28px] leading-none font-semibold tracking-[-0.02em]">{value}</p>}
      {note && !loading && <p className="mt-1.5 text-[12px] leading-4 text-ink-soft">{note}</p>}
    </div>
  )
}
