// Shared ApexCharts settings that make the charts part of the page rather
// than a widget dropped onto it: Archivo type, the scene's ink colours on the
// details surface, no toolbar, no in-chart titles (each chart sits under an
// HTML heading), and no animation when the visitor asks for reduced motion.
import type { ApexOptions } from 'apexcharts'
import { mix } from '../../scene/color'
import type { Palette } from '../../scene/palettes'
import { surfaceFor } from '../../lib/surface'

export interface ChartColours {
  surface: string
  ink: string
  inkSoft: string
  rule: string // gridlines and axis lines: visible, but quieter than data
}

export function chartColours(p: Palette): ChartColours {
  const surface = surfaceFor(p)
  return { surface, ink: p.ink, inkSoft: p.inkSoft, rule: mix(surface, p.ink, 0.2) }
}

// Hour labels for a 24-point axis. Every hour is a category, so the tooltip
// can name it, but only every third is printed to keep the axis legible.
export const HOUR_CATEGORIES = Array.from(
  { length: 24 },
  (_, h) => `${String(h).padStart(2, '0')}:00`,
)
export const everyThirdHour = (value: string) =>
  HOUR_CATEGORIES.indexOf(value) % 3 === 0 ? value : ''

export function baseOptions(c: ChartColours, reducedMotion: boolean): ApexOptions {
  return {
    chart: {
      fontFamily: '"Archivo", sans-serif',
      foreColor: c.inkSoft,
      background: 'transparent',
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: { enabled: !reducedMotion },
      parentHeightOffset: 0,
    },
    dataLabels: { enabled: false },
    grid: { borderColor: c.rule, padding: { left: 4, right: 8 } },
    legend: {
      position: 'top',
      horizontalAlign: 'left',
      fontSize: '14px',
      labels: { colors: c.ink },
    },
    xaxis: {
      axisBorder: { color: c.rule },
      axisTicks: { color: c.rule },
      tooltip: { enabled: false },
    },
    // The tooltip box itself is styled in index.css from the same variables.
    tooltip: { theme: 'light' },
  }
}
