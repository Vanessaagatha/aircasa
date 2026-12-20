/**
 * "Environment" view of the 3D room: clickable temperature / humidity markers, a warm/cool tint
 * and an open/close toggle per window that switches on schematic airflow arrows.
 *
 * The airflow arrows reuse the empirical ventilation estimate from the Airflow Lab. They are an
 * ILLUSTRATION of likely direction and relative strength, not a validated airflow or heat-transfer
 * simulation, and window state is not an input to the AI forecast.
 */
import { useMemo, useState } from 'react'
import { Html } from '@react-three/drei'
import { AppWindow, Droplets, Info, Thermometer, X } from 'lucide-react'
import { useSettings } from '@/context/SettingsContext'
import { useCurrentWeather, useLatestReading } from '@/features/environment/useEnvironment'
import { AirflowLayer, openingFrame } from '@/features/simulation/AirflowLayer'
import { estimateVentilation } from '@/features/simulation/ventilation'
import { fmtPct, fmtRelative, fmtTemp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Room } from '@/types'
import { LazyRoomViewer } from './LazyRoomViewer'
import { ApplianceMeshes } from './ApplianceMeshes'

type Band = 'cool' | 'comfortable' | 'warm' | 'hot' | 'unknown'

function band(t: number | null, warm: number, hot: number): Band {
  if (t == null) return 'unknown'
  if (t < 24) return 'cool'
  if (t < warm) return 'comfortable'
  if (t < hot) return 'warm'
  return 'hot'
}

const BAND_STYLE: Record<Band, { label: string; color: string; chip: string }> = {
  cool: { label: 'Cool', color: '#3fa7d6', chip: 'bg-mist-100 text-mist-700' },
  comfortable: { label: 'Comfortable', color: '#3d7a52', chip: 'bg-breeze-100 text-breeze-700' },
  warm: { label: 'Warm', color: '#e08a3c', chip: 'bg-ochre-100 text-ochre-700' },
  hot: { label: 'Hot', color: '#c4553a', chip: 'bg-clay-100 text-clay-700' },
  unknown: { label: 'No reading', color: '#a3aaa2', chip: 'bg-canvas text-ink-muted' },
}

type MarkerId = 'indoor' | 'outdoor' | `win-${string}`

function Marker({ position, label, value, color, active, onClick }: { position: [number, number, number]; label: string; value: string; color: string; active: boolean; onClick: () => void }) {
  return (
    <Html position={position} center zIndexRange={[20, 0]}>
      <button
        onClick={onClick}
        className={cn(
          'flex items-center gap-1.5 rounded-full border bg-white/95 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-[#1c2620] shadow-md backdrop-blur transition-transform hover:scale-105',
          active ? 'border-[#1e4530] ring-2 ring-[#1e4530]/30' : 'border-white',
        )}
        aria-label={`${label}: ${value}`}
      >
        <span className="size-2.5 rounded-full" style={{ background: color }} />
        <span className="font-normal text-[#5b665f]">{label}</span>
        <span className="tabular">{value}</span>
      </button>
    </Html>
  )
}

/** Faint coloured volume inside the room that signals warm vs cool. */
function TintVolume({ room, color }: { room: Room; color: string }) {
  const { length: L, width: W, height: H } = room.dimensions
  return (
    <mesh position={[0, H / 2, 0]} renderOrder={-1}>
      <boxGeometry args={[L - 0.15, H - 0.1, W - 0.15]} />
      <meshBasicMaterial color={color} transparent opacity={0.09} depthWrite={false} />
    </mesh>
  )
}

export function RoomEnvironmentView({ room }: { room: Room }) {
  const { settings } = useSettings()
  const reading = useLatestReading(room)
  const weather = useCurrentWeather()
  const [openIds, setOpenIds] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<MarkerId | null>('indoor')
  const [showTint, setShowTint] = useState(true)

  const r = reading.data?.status === 'ok' ? reading.data : null
  const w = weather.data
  const indoorT = r?.temperatureC ?? null
  const outdoorT = w?.temperatureC ?? null
  const b = band(indoorT, settings.thresholds.warmIndoorC, settings.thresholds.hotIndoorC)
  const demo = settings.dataMode === 'demo'
  const operable = room.windows.filter((x) => x.operable)
  const H = room.dimensions.height

  const vent = useMemo(() => {
    if (!openIds.size || indoorT == null || outdoorT == null) return null
    return estimateVentilation(room, openIds, {
      windSpeed: w?.windSpeedMs ?? 1,
      windFromDeg: w?.windDirectionDeg ?? 180,
      indoorC: indoorT,
      outdoorC: outdoorT,
      internalDoorsOpen: true,
      assumptions: settings.simulation,
    })
  }, [room, openIds, indoorT, outdoorT, w?.windSpeedMs, w?.windDirectionDeg, settings.simulation])

  const outdoorPos = useMemo<[number, number, number]>(() => {
    const front = room.windows.find((x) => x.wall === 'front') ?? room.windows[0]
    if (front) {
      const f = openingFrame(room, front)
      const p = f.centre.clone().addScaledVector(f.outward, 1.1)
      return [p.x, p.y + 0.4, p.z]
    }
    return [0, H + 0.6, room.dimensions.width / 2 + 1]
  }, [room, H])

  const toggle = (id: string) =>
    setOpenIds((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const detail = (() => {
    if (selected === 'indoor')
      return {
        title: 'Indoor (room sensor)',
        rows: [
          ['Temperature', fmtTemp(indoorT)],
          ['Humidity', fmtPct(r?.humidityPct ?? null)],
          ['Status', BAND_STYLE[b].label],
          ['Reading', r ? fmtRelative(r.timestamp) : reading.data ? `Sensor ${reading.data.status}` : '…'],
        ],
      }
    if (selected === 'outdoor')
      return {
        title: 'Outdoor (weather service)',
        rows: [
          ['Temperature', fmtTemp(outdoorT)],
          ['Humidity', fmtPct(w?.humidityPct ?? null)],
          ['Wind', w?.windSpeedMs != null ? `${w.windSpeedMs.toFixed(1)} m/s` : '—'],
          ['Source', w?.sourceLabel ?? '…'],
        ],
      }
    if (selected?.startsWith('win-')) {
      const win = room.windows.find((x) => `win-${x.id}` === selected)
      if (!win) return null
      return {
        title: win.label || 'Window',
        rows: [
          ['Size', `${win.width.toFixed(2)} × ${win.height.toFixed(2)} m`],
          ['Can open', win.operable ? 'Yes' : 'No'],
          ['State (illustration)', openIds.has(win.id) ? 'Open' : 'Closed'],
          ['Shading', win.hasShading ? 'Yes' : 'No'],
        ],
      }
    }
    return null
  })()

  return (
    <div className="relative h-full">
      <LazyRoomViewer
        room={room}
        defaultLabels={false}
        hideCaptions
        sceneChildren={
          <>
            <ApplianceMeshes room={room} />
            {showTint && <TintVolume room={room} color={BAND_STYLE[b].color} />}
            {vent && indoorT != null && outdoorT != null && <AirflowLayer room={room} vent={vent} indoorC={indoorT} outdoorC={outdoorT} />}
            <Marker
              position={[0, H * 0.62, 0]}
              label="Indoor"
              value={`${fmtTemp(indoorT)} · ${fmtPct(r?.humidityPct ?? null)}`}
              color={BAND_STYLE[b].color}
              active={selected === 'indoor'}
              onClick={() => setSelected('indoor')}
            />
            <Marker
              position={outdoorPos}
              label="Outdoor"
              value={fmtTemp(outdoorT)}
              color={outdoorT != null && indoorT != null ? (outdoorT < indoorT ? '#3fa7d6' : '#e08a3c') : '#a3aaa2'}
              active={selected === 'outdoor'}
              onClick={() => setSelected('outdoor')}
            />
            {room.windows.map((win) => {
              const f = openingFrame(room, win)
              const p = f.centre.clone().addScaledVector(f.outward, -0.25)
              return (
                <Marker
                  key={win.id}
                  position={[p.x, p.y + win.height / 2 + 0.15, p.z]}
                  label={win.label || 'Window'}
                  value={openIds.has(win.id) ? 'Open' : 'Closed'}
                  color={openIds.has(win.id) ? '#2a8a7b' : '#a3aaa2'}
                  active={selected === `win-${win.id}`}
                  onClick={() => setSelected(`win-${win.id}`)}
                />
              )
            })}
          </>
        }
      />

      {/* Controls. z-30 keeps them above the 3D markers, which drei renders with z-index up to 20 (zIndexRange). */}
      <div className="absolute top-3 left-3 z-30 w-[min(280px,calc(100%-1.5rem))] space-y-2">
        <div className="rounded-xl bg-surface/95 p-3 shadow-card ring-1 ring-line backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-ink">{room.name}</p>
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', BAND_STYLE[b].chip)}>{BAND_STYLE[b].label}</span>
          </div>
          <div className="tabular mt-1.5 flex gap-4 text-[12px] text-ink-soft">
            <span className="flex items-center gap-1">
              <Thermometer className="size-3.5" /> {fmtTemp(indoorT)}
            </span>
            <span className="flex items-center gap-1">
              <Droplets className="size-3.5" /> {fmtPct(r?.humidityPct ?? null)}
            </span>
          </div>
          {demo && <p className="mt-1.5 text-[11px] text-ochre-700">Demo data — synthetic readings</p>}
          <label className="mt-2 flex items-center gap-2 text-[11px] text-ink-muted">
            <input type="checkbox" checked={showTint} onChange={(e) => setShowTint(e.target.checked)} className="accent-breeze-600" />
            Warm/cool tint (blue &lt; 24 °C, green comfortable, orange ≥ {settings.thresholds.warmIndoorC} °C, red ≥ {settings.thresholds.hotIndoorC} °C)
          </label>
        </div>

        <div className="rounded-xl bg-surface/95 p-3 shadow-card ring-1 ring-line backdrop-blur">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
            <AppWindow className="size-3.5" /> Windows (illustration)
          </p>
          {operable.length ? (
            <ul className="mt-2 space-y-1.5">
              {operable.map((win) => (
                <li key={win.id} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate text-ink-soft">{win.label || 'Window'}</span>
                  <button
                    onClick={() => toggle(win.id)}
                    aria-pressed={openIds.has(win.id)}
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                      openIds.has(win.id) ? 'bg-mist-500 text-white' : 'bg-canvas text-ink-soft ring-1 ring-line hover:bg-breeze-50',
                    )}
                  >
                    {openIds.has(win.id) ? 'Open' : 'Closed'}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[11px] text-ink-muted">No operable windows in this room.</p>
          )}
          {openIds.size > 0 && (indoorT == null || outdoorT == null) && <p className="mt-2 text-[11px] text-ochre-700">Airflow arrows need indoor and outdoor readings.</p>}
          <p className="mt-2 flex gap-1.5 text-[10.5px] leading-4 text-ink-muted">
            <Info className="mt-px size-3 shrink-0" />
            Illustrative airflow — not a validated physical simulation. Blue arrows: air cooler than the room; orange: warmer. Window state does not change
            the AI forecast.
          </p>
        </div>
      </div>

      {detail && (
        <div className="absolute right-3 bottom-3 z-30 w-[min(240px,calc(100%-1.5rem))] rounded-xl bg-surface/95 p-3 shadow-card ring-1 ring-line backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold text-ink">{detail.title}</p>
            <button onClick={() => setSelected(null)} aria-label="Close details" className="text-ink-muted hover:text-ink">
              <X className="size-3.5" />
            </button>
          </div>
          <dl className="mt-2 space-y-1 text-[12px]">
            {detail.rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="tabular text-right font-medium text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  )
}
