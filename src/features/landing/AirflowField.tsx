import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { THERMAL } from './thermal'

/**
 * Landing background: air made visible. Particles drift through a smooth flow field and leave short trails,
 * coloured on a thermal ramp from cool (left) to warm (right), the way a room heats from its sunny side.
 * Decorative only, not a simulation. Pauses off-screen and in hidden tabs; draws one still frame for reduced motion.
 */


function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const RAMP = THERMAL.map(hexToRgb)

function rampAt(t: number): string {
  const x = Math.min(0.999, Math.max(0, t)) * (RAMP.length - 1)
  const i = Math.floor(x)
  const f = x - i
  const a = RAMP[i]
  const b = RAMP[i + 1]
  return `${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)}`
}

/** cheap smooth pseudo-noise angle field */
function angleAt(x: number, y: number, t: number): number {
  return Math.sin(x * 0.0021 + t * 0.00012) * 1.6 + Math.cos(y * 0.0034 - t * 0.0001) * 1.1 + Math.sin((x + y) * 0.0012) * 0.8 - 0.35
}

interface P {
  x: number
  y: number
  life: number
}

export function AirflowField({ className, density = 1, bg = '#0e1411' }: { className?: string; density?: number; bg?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion')
    const [br, bgG, bb] = hexToRgb(bg)

    let w = 0
    let h = 0
    let parts: P[] = []
    let raf = 0
    let visible = true

    const spawn = (): P => ({ x: Math.random() * w, y: Math.random() * h, life: 60 + Math.random() * 180 })

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const r = canvas.getBoundingClientRect()
      w = Math.max(1, r.width)
      h = Math.max(1, r.height)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
      const count = Math.round(Math.min(1400, (w * h) / 1100) * density)
      parts = Array.from({ length: count }, spawn)
    }

    const step = (t: number, fade: number) => {
      ctx.fillStyle = `rgba(${br},${bgG},${bb},${fade})`
      ctx.fillRect(0, 0, w, h)
      ctx.lineWidth = 1.4
      for (const p of parts) {
        const a = angleAt(p.x, p.y, t)
        const nx = p.x + Math.cos(a) * 2.2
        const ny = p.y + Math.sin(a) * 2.2
        ctx.strokeStyle = `rgba(${rampAt(p.x / w)},0.8)`
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(nx, ny)
        ctx.stroke()
        p.x = nx
        p.y = ny
        p.life -= 1
        if (p.life <= 0 || p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) Object.assign(p, spawn())
      }
    }

    const loop = (t: number) => {
      step(t, 0.035)
      raf = requestAnimationFrame(loop)
    }
    const start = () => {
      cancelAnimationFrame(raf)
      if (reduce) {
        // one still frame of streamlines
        for (let i = 0; i < 140; i++) step(0, 0.02)
        return
      }
      if (visible && !document.hidden) raf = requestAnimationFrame(loop)
    }

    resize()
    start()
    const ro = new ResizeObserver(() => {
      resize()
      start()
    })
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) start()
      else cancelAnimationFrame(raf)
    })
    io.observe(canvas)
    const onVis = () => (document.hidden ? cancelAnimationFrame(raf) : start())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [density, bg])

  return <canvas ref={ref} className={cn('pointer-events-none block', className)} aria-hidden />
}
