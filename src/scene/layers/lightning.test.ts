import { describe, it, expect } from 'vitest'
import { ZERO_LEVELS } from '../levels'
import { decayFlash } from '../engine'
import type { LayerContext } from '../engine'
import type { SceneKind } from '../types'
import { MIN_STRIKE_GAP, createBolt, createLightningLayer, nextStrikeDelay } from './lightning'

// Small seeded generator so bolt shapes are reproducible in tests.
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

const ctx = (kind: SceneKind, reducedMotion = false): LayerContext => ({
  width: 800,
  height: 600,
  time: 0,
  params: {
    kind,
    intensity: 'moderate',
    precip: 'rain',
    isDay: false,
    windKph: 10,
    windDegree: 0,
    sunProgress: null,
  },
  levels: { ...ZERO_LEVELS, storm: kind === 'storm' ? 1 : 0, rain: 1 },
  mask: null,
  budget: 300,
  reducedMotion,
})

function strikeTimes(kind: SceneKind, reducedMotion = false, seconds = 40) {
  const times: number[] = []
  let t = 0
  const layer = createLightningLayer(() => times.push(t), seeded(7))
  const c = ctx(kind, reducedMotion)
  for (let i = 0; i < seconds * 60; i++) {
    t += 1 / 60
    layer.update(1 / 60, c)
  }
  return times
}

describe('nextStrikeDelay', () => {
  it('waits between 4 and 10 seconds', () => {
    expect(nextStrikeDelay(() => 0)).toBe(4)
    expect(nextStrikeDelay(() => 0.999)).toBeLessThan(10)
    expect(MIN_STRIKE_GAP).toBe(4)
  })
})

describe('lightning layer', () => {
  it('strikes during a storm, at most one flash sequence every 4 s', () => {
    const times = strikeTimes('storm')
    expect(times.length).toBeGreaterThan(2)
    // A sequence is a strike and any re-strikes that follow it within a second.
    const starts = times.filter((t, i) => i === 0 || t - times[i - 1] > 1)
    for (let i = 1; i < starts.length; i++)
      expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(4)
  })

  it('never strikes outside a storm', () => {
    expect(strikeTimes('rain')).toEqual([])
  })

  it('never strikes under reduced motion', () => {
    expect(strikeTimes('storm', true)).toEqual([])
  })
})

describe('createBolt', () => {
  it('runs from the start point to the end point', () => {
    const bolt = createBolt(400, 0, 380, 500, seeded(3))
    const trunk = bolt.trunk
    expect(trunk.slice(0, 2)).toEqual([400, 0])
    expect(trunk.slice(-2)).toEqual([380, 500])
    expect(trunk.length / 2).toBeGreaterThan(8) // split into a jagged line
  })

  it('stays near the straight line and grows branches off the trunk', () => {
    const bolt = createBolt(400, 0, 400, 500, seeded(11))
    for (let i = 0; i < bolt.trunk.length; i += 2)
      expect(Math.abs(bolt.trunk[i] - 400)).toBeLessThan(150)
    expect(bolt.branches.length).toBeGreaterThan(0)
    for (const b of bolt.branches) {
      // Every branch starts on a trunk vertex.
      const starts = []
      for (let i = 0; i < bolt.trunk.length; i += 2)
        starts.push(`${bolt.trunk[i]},${bolt.trunk[i + 1]}`)
      expect(starts).toContain(`${b[0]},${b[1]}`)
    }
  })
})

describe('decayFlash', () => {
  it('falls from 1 to 0 over about 300 ms', () => {
    expect(decayFlash(1, 0.15)).toBeCloseTo(0.5, 5)
    expect(decayFlash(1, 0.3)).toBe(0)
    expect(decayFlash(0, 0.1)).toBe(0)
  })
})
