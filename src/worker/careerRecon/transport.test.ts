// @vitest-environment node
import { EventEmitter, once } from 'node:events'
import { PassThrough } from 'node:stream'
import { expect, it, vi } from 'vitest'
import type { LookupAddress, LookupAllOptions } from 'node:dns'
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { getPage, MAX_BYTES } from './transport'

vi.mock('node:dns/promises', () => ({ lookup: vi.fn() }))
vi.mock('node:https', () => ({ request: vi.fn() }))

it.each(['10.0.0.1', '127.0.0.1', '169.254.169.254', '192.0.2.1', '240.0.0.1'])(
  'rejects mixed public and %s DNS answers before opening a socket', async address => {
    vi.mocked(lookup as (host: string, options: LookupAllOptions) => Promise<LookupAddress[]>)
      .mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }, { address, family: 4 }])
    await expect(getPage(new URL('https://jobs.example.com'), new AbortController().signal)).rejects.toThrow('unsafe_dns')
    expect(request).not.toHaveBeenCalled()
  },
)

it('pins the DNS result while capping the streamed response', async () => {
  vi.mocked(lookup as (host: string, options: LookupAllOptions) => Promise<LookupAddress[]>).mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }])
  const stream = Object.assign(new PassThrough(), { statusCode: 200, headers: { 'content-type': 'text/html' } })
  const socket = Object.assign(new EventEmitter(), { end: vi.fn() })
  const mockRequest = (_url: unknown, options: { rejectUnauthorized: boolean; maxHeaderSize: number; lookup: (host: string, options: object, callback: (error: Error | null, address: string, family: number) => void) => void }, callback: (response: typeof stream) => void) => {
    expect(options.rejectUnauthorized).toBe(true)
    expect(options.maxHeaderSize).toBe(16 * 1024)
    options.lookup('jobs.example.com', {}, (error, address, family) => {
      expect([error, address, family]).toEqual([null, '8.8.8.8', 4])
    })
    callback(stream)
    stream.end(Buffer.alloc(MAX_BYTES + 1, 'a'))
    return socket
  }
  vi.mocked(request).mockImplementation(mockRequest as unknown as typeof request)
  const closed = once(stream, 'close')
  const page = await getPage(new URL('https://jobs.example.com'), new AbortController().signal)
  expect(page.truncated).toBe(true)
  expect(Buffer.byteLength(page.body)).toBe(MAX_BYTES)
  await closed
})
