import { describe, it, expect, vi, afterEach } from 'vitest'
import { createSequencer, letterStagger, wait } from './sequencer'

// A step that stays pending until the test releases it, so a run can be held
// "between steps" while another one starts.
function gate() {
  let open!: () => void
  const done = new Promise<void>((r) => (open = r))
  return { step: () => done, open }
}

describe('createSequencer', () => {
  it('runs every step in order and resolves done', async () => {
    const seen: number[] = []
    const result = await createSequencer().run([
      () => void seen.push(1),
      async () => void seen.push(2),
    ])
    expect(seen).toEqual([1, 2])
    expect(result).toBe('done')
  })

  it('cancels a run at the next step boundary when another starts', async () => {
    const seq = createSequencer()
    const first = gate()
    const later = vi.fn()
    const a = seq.run([first.step, later])
    const bStep = vi.fn()
    const b = seq.run([bStep])
    first.open()
    expect(await a).toBe('cancelled')
    expect(later).not.toHaveBeenCalled()
    expect(await b).toBe('done')
    expect(bStep).toHaveBeenCalledTimes(1)
  })

  it('hands each step a signal that aborts when the run is superseded', async () => {
    const seq = createSequencer()
    let signal: AbortSignal | null = null
    const first = gate()
    const a = seq.run([
      (s) => {
        signal = s
        return first.step()
      },
    ])
    expect(signal!.aborted).toBe(false)
    void seq.run([])
    expect(signal!.aborted).toBe(true)
    first.open()
    expect(await a).toBe('cancelled')
  })

  it('cancel() stops the current run', async () => {
    const seq = createSequencer()
    const first = gate()
    const later = vi.fn()
    const a = seq.run([first.step, later])
    seq.cancel()
    first.open()
    expect(await a).toBe('cancelled')
    expect(later).not.toHaveBeenCalled()
  })
})

describe('wait', () => {
  afterEach(() => vi.useRealTimers())

  it('resolves after the delay', async () => {
    vi.useFakeTimers()
    const done = vi.fn()
    void wait(600).then(done)
    await vi.advanceTimersByTimeAsync(599)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toHaveBeenCalled()
  })

  it('resolves early when its signal aborts', async () => {
    vi.useFakeTimers()
    const ctrl = new AbortController()
    const done = vi.fn()
    void wait(600, ctrl.signal).then(done)
    ctrl.abort()
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toHaveBeenCalled()
  })
})

describe('letterStagger', () => {
  it('fits 30 letters inside the swap budget, in order', () => {
    const d = letterStagger(30)
    expect(d).toHaveLength(30)
    expect(d[0]).toBe(0)
    expect(d.at(-1)).toBeLessThanOrEqual(350)
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1])
  })

  it('starts a single letter at once', () => {
    expect(letterStagger(1)).toEqual([0])
    expect(letterStagger(0)).toEqual([])
  })

  it('keeps a readable rhythm for short names instead of stretching them', () => {
    const d = letterStagger(4)
    expect(d.at(-1)).toBeLessThan(350)
    expect(d[1] - d[0]).toBeGreaterThan(0)
  })
})
