// Rain per hour over three days as a heatmap: a row per day, a cell per hour,
// shaded by band (none, light, moderate, heavy) rather than by raw amount, so
// one downpour does not wash every other hour out to the same pale tint. The
// bands are a single ink ramp on the details surface, darkest for heavy rain,
// and the legend names them.
import { useMemo } from 'react'
import ApexCharts from 'react-apexcharts'
import type { ApexOptions } from 'apexcharts'
import type { Units } from '../../app/weatherSlice'
import { mix } from '../../scene/color'
import type { Forecast } from '../../types/weatherTypes'
import { HOUR_CATEGORIES, baseOptions, everyThirdHour, type ChartColours } from './chartTheme'
import { dayLabel, rainBands } from './hours'

interface RainChartProps {
  forecast: Forecast
  units: Units
  colours: ChartColours
  reducedMotion: boolean
}

// How far each band sits along the ramp from the surface to full ink.
const BAND_SHADE = { None: 0.07, Light: 0.3, Moderate: 0.62, Heavy: 1 } as const

export default function RainChart({ forecast, units, colours: c, reducedMotion }: RainChartProps) {
  const unit = units === 'metric' ? 'mm' : 'in'

  // ApexCharts draws heatmap rows bottom-up, so the days go in reversed to
  // put today on top.
  const series = useMemo(
    () =>
      forecast.forecastday
        .map((d, i) => ({
          name: dayLabel(d.date, i),
          data: d.hour.map((h, hour) => ({
            x: HOUR_CATEGORIES[hour],
            y: (units === 'metric' ? h.precip_mm : h.precip_in) ?? 0,
          })),
        }))
        .reverse(),
    [forecast, units],
  )

  const options = useMemo<ApexOptions>(() => {
    const base = baseOptions(c, reducedMotion)
    return {
      ...base,
      chart: { ...base.chart, type: 'heatmap' },
      // Gaps between cells in the surface colour keep the grid readable.
      stroke: { width: 2, colors: [c.surface] },
      plotOptions: {
        heatmap: {
          radius: 0,
          enableShades: false,
          colorScale: {
            ranges: rainBands(units).map((b) => ({
              from: b.from,
              to: b.to,
              name: b.name,
              color: mix(c.surface, c.ink, BAND_SHADE[b.name]),
            })),
          },
        },
      },
      xaxis: {
        ...base.xaxis,
        labels: { rotate: 0, hideOverlappingLabels: true, formatter: everyThirdHour },
      },
      yaxis: { labels: { style: { colors: c.ink, fontSize: '13px' } } },
      tooltip: {
        ...base.tooltip,
        y: { formatter: (v: number) => `${v} ${unit}` },
      },
    }
  }, [c, reducedMotion, units, unit])

  return <ApexCharts type="heatmap" options={options} series={series} height={260} width="100%" />
}
