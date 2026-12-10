import { describe, it, expect, vi } from 'vitest'
import { lazy, Suspense } from 'react'
import { render, screen } from '@testing-library/react'
import ChartBoundary from './ChartBoundary'

describe('ChartBoundary', () => {
  it('renders nothing in place of a chart whose chunk fails to load, keeping the rest', async () => {
    // React logs caught render errors; keep the test output clean.
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = lazy(() => Promise.reject(new Error('chunk failed')))
    render(
      <div>
        <p>Wind caption</p>
        <ChartBoundary>
          <Suspense fallback={<span>loading</span>}>
            <Broken />
          </Suspense>
        </ChartBoundary>
      </div>,
    )
    expect(await screen.findByText('Wind caption')).toBeInTheDocument()
    await vi.waitFor(() => expect(screen.queryByText('loading')).not.toBeInTheDocument())
    spy.mockRestore()
  })

  it('renders its chart when nothing goes wrong', () => {
    render(
      <ChartBoundary>
        <span>chart</span>
      </ChartBoundary>,
    )
    expect(screen.getByText('chart')).toBeInTheDocument()
  })
})
