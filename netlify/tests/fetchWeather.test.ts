// @vitest-environment node
// Lives outside netlify/functions/: Netlify deploys every file in that folder as a function.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HandlerEvent, HandlerContext } from '@netlify/functions'

vi.mock('axios', () => {
  const get = vi.fn()
  return {
    default: {
      get,
      isAxiosError: (e: unknown) => Boolean((e as { isAxiosError?: boolean })?.isAxiosError),
    },
  }
})

import axios from 'axios'
import { handler, resolveQuery } from '../functions/fetchWeather'
import { corsHeaders } from '../functions/_shared/http'

const get = vi.mocked(axios.get)

const axiosError = (status: number, message: string) =>
  Object.assign(new Error('Request failed'), {
    isAxiosError: true,
    response: { status, data: { error: { message } } },
  })

const call = (body: unknown, headers: Record<string, string> = {}) =>
  handler(
    { httpMethod: 'POST', headers, body: JSON.stringify(body) } as unknown as HandlerEvent,
    {} as HandlerContext,
  ) as Promise<{ statusCode: number; body: string }>

beforeEach(() => {
  get.mockReset()
})

describe('resolveQuery', () => {
  it('trims a typed query', () => {
    expect(resolveQuery('  Paris ', '1.2.3.4')).toBe('Paris')
  })
  it('uses the IP when the query is empty', () => {
    expect(resolveQuery('', '1.2.3.4')).toBe('1.2.3.4')
  })
  it('falls back to Vancouver with neither', () => {
    expect(resolveQuery(undefined, undefined)).toBe('Vancouver')
  })
})

describe('handler', () => {
  it('retries with Vancouver when the IP lookup is rejected on first load', async () => {
    get.mockRejectedValueOnce(axiosError(400, 'No matching location found.'))
    get.mockResolvedValueOnce({ data: { location: { name: 'Vancouver' } } })
    const res = await call({}, { 'x-nf-client-connection-ip': '127.0.0.1' })
    expect(res.statusCode).toBe(200)
    expect(get).toHaveBeenCalledTimes(2)
    expect(get.mock.calls[0][1]?.params.q).toBe('127.0.0.1')
    expect(get.mock.calls[1][1]?.params.q).toBe('Vancouver')
  })

  it('does not fall back for a typed query', async () => {
    get.mockRejectedValueOnce(axiosError(400, 'No matching location found.'))
    const res = await call({ query: 'Nowhereville' })
    expect(res.statusCode).toBe(400)
    expect(JSON.parse(res.body).error).toBe('No matching location found.')
    expect(get).toHaveBeenCalledTimes(1)
  })

  it.each(['{"query": "Par', 'null', '"Paris"'])(
    'rejects the malformed body %s with a 400 and a fixed message',
    async (body) => {
      const res = (await handler(
        { httpMethod: 'POST', headers: {}, body } as unknown as HandlerEvent,
        {} as HandlerContext,
      )) as { statusCode: number; body: string }
      expect(res.statusCode).toBe(400)
      expect(JSON.parse(res.body)).toEqual({ error: 'Invalid request body.' })
      expect(get).not.toHaveBeenCalled()
    },
  )
})

describe('corsHeaders', () => {
  it('echoes an allowed origin', () => {
    const origin = 'https://live-weather-api-calls.netlify.app'
    expect(corsHeaders(origin)['Access-Control-Allow-Origin']).toBe(origin)
  })
  it('blanks an unknown origin', () => {
    expect(corsHeaders('https://evil.example')['Access-Control-Allow-Origin']).toBe('')
  })
})
