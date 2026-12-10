// Three parallax cloud decks on the back canvas. Each deck is a seamless noise
// tile, posterised into flat two-tone shapes and drifted with the wind. Farther
// decks are higher, fainter and slower: the speed difference between them is
// what makes the sky feel deep, with no 3D maths at all.
import { createPaletteFade } from '../palettes'
import {
  createTintedPattern,
  fillTiled,
  driftDirection,
  driftSpeed,
  posterise,
  createTileSet,
  stepAppear,
  type NoiseSpec,
  type TileSet,
} from '../noise'
import type { Layer } from '../engine'

interface Deck {
  depth: number // drift speed factor; 1 is the nearest deck
  opacity: number
  top: number // share of the viewport height where the deck starts
  height: number // share of the viewport height it covers
  spec: NoiseSpec
}

// Shapes thin out toward the top and bottom of each deck so it never ends in
// a hard line, and break into flat steps: a soft outer tone and a solid core.
const cloudShape = (n: number, y: number) => {
  const edge = Math.max(0, 1 - y / 0.2) * 0.5 + y * y * 0.45
  return posterise(
    (n - 0.5) * 2.6 + 0.5 - edge,
    [
      [0.5, 0.5],
      [0.6, 1],
    ],
    0.02,
  )
}

const deck = (
  depth: number,
  opacity: number,
  top: number,
  height: number,
  seed: number,
  freqX: number,
): Deck => ({
  depth,
  opacity,
  top,
  height,
  spec: {
    width: 1600,
    height: 420,
    freqX,
    freqY: freqX * 1.6,
    octaves: 2,
    seed,
    shape: cloudShape,
  },
})

const DECKS: Deck[] = [
  deck(0.35, 0.5, 0, 0.32, 7, 0.0028),
  deck(0.6, 0.72, 0.04, 0.42, 19, 0.0021),
  deck(1, 0.92, 0.1, 0.5, 31, 0.0016),
]

// `tileSet` is injectable so tests can hand over tiles without rasterising.
export function createCloudsLayer(
  tileSet: TileSet = createTileSet(DECKS.map((d) => d.spec)),
): Layer {
  const fade = createPaletteFade()
  const tiles = tileSet.tiles
  const tints = DECKS.map(() => createTintedPattern())
  const offsets = DECKS.map((_, i) => i * 400) // decks start out of step
  // Per deck, as each tile arrives on its own (see stepAppear).
  const appear = DECKS.map(() => 0)
  let colour = ''

  // Rasterised once, in idle time; a deck simply isn't drawn until ready. Most
  // scenes show cloud, so the build starts now rather than on first need.
  tileSet.load()

  return {
    ready: tileSet.ready,
    update(dt, c) {
      colour = fade.update(dt, c.params.kind, c.params.isDay, c.reducedMotion).cloud
      DECKS.forEach((_, i) => (appear[i] = stepAppear(appear[i], !!tiles[i], dt, c.reducedMotion)))
      if (c.reducedMotion) return
      const v = driftSpeed(c.params.windKph) * driftDirection(c.params.windDegree)
      // Kept within one tile width; the pattern repeats, so only the remainder matters.
      DECKS.forEach((d, i) => (offsets[i] = (offsets[i] + v * d.depth * dt) % d.spec.width))
    },
    draw(back, _front, c) {
      const amount = Math.min(1, c.levels.clouds)
      if (amount <= 0.001) return
      DECKS.forEach((d, i) => {
        const tile = tiles[i]
        if (!tile) return
        // Cover grows deck by deck rather than every deck fading together:
        // a partly cloudy sky (0.45) is the far deck and a hint of the middle
        // one, so it reads as broken cloud rather than faint overcast.
        const share = Math.min(1, Math.max(0, amount * DECKS.length - i)) * appear[i]
        if (share <= 0.001) return
        const pattern = tints[i](back, tile, d.spec.width, d.spec.height, colour)
        if (!pattern) return
        back.globalAlpha = share * d.opacity
        fillTiled(
          back,
          pattern,
          offsets[i],
          d.top * c.height,
          d.spec.height,
          d.height * c.height,
          c.width,
        )
      })
      back.globalAlpha = 1
    },
    clear() {
      tileSet.dispose()
    },
  }
}
