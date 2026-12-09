import { describe, expect, it, vi } from 'vitest'
import { probeWorkdayFirstPages } from './workdayFirstPageProbe'

const ids = ['src-workday-nvidia', 'src-workday-adobe']
const allApprovedIds = [
  'src-workday-nvidia',
  'src-workday-adobe',
  'src-workday-salesforce',
  'src-workday-postman',
  'src-workday-thermo-fisher',
  'src-wd-kyndryl',
  'src-workday-target',
  'src-workday-redhat',
  'src-workday-broadcom',
  'src-workday-micron',
]

describe('Workday first-page isolation probe', () => {
  it('makes exactly one first-page request per source, spaces tenants, and continues after a 429', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(Response.json({ total: 0, jobPostings: [] }))
    const sleep = vi.fn(async () => {})
    const report = await probeWorkdayFirstPages({
      sourceIds: ids, intervalMs: 5_000, customFetch: fetcher, sleep,
    })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledTimes(1)
    expect(sleep).toHaveBeenCalledWith(5_000)
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Accept: 'application/json',
    })
    expect(fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { appliedFacets: {}, limit: 1, offset: 0, searchText: '' },
      { appliedFacets: {}, limit: 1, offset: 0, searchText: '' },
    ])
    expect(report.results.map(result => result.outcome)).toEqual(['rate_limited', 'success'])
    expect(report.requestCount).toBe(2)
  })

  it('enforces the ten-request ceiling and makes one request for each approved source', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ total: 0, jobPostings: [] }),
    )
    const report = await probeWorkdayFirstPages({
      sourceIds: allApprovedIds, intervalMs: 5_000, customFetch: fetcher, sleep: async () => {},
    })
    expect(fetcher).toHaveBeenCalledTimes(10)
    expect(report.requestCount).toBe(10)
    await expect(probeWorkdayFirstPages({
      sourceIds: [...allApprovedIds, 'src-workday-nvidia'],
      intervalMs: 5_000, customFetch: fetcher,
    })).rejects.toThrow()
    expect(fetcher).toHaveBeenCalledTimes(10)
  })

  it('does not expose URLs, response bodies, or raw header values', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(
      JSON.stringify({ total: 0, jobPostings: [] }),
      { status: 200, headers: { 'x-request-id': 'secret-value', server: 'edge' } },
    ))
    const report = await probeWorkdayFirstPages({
      sourceIds: [ids[0]], intervalMs: 5_000, customFetch: fetcher,
    })
    const serialized = JSON.stringify(report)
    expect(serialized).not.toMatch(/https:\/\/|secret-value|edge|jobPostings/)
    expect(report.results[0].headersPresent).toMatchObject({ server: true, 'x-request-id': true })
  })

  it('rejects duplicate, unapproved, or overly fast selections before fetching', async () => {
    const fetcher = vi.fn<typeof fetch>()
    await expect(probeWorkdayFirstPages({
      sourceIds: [ids[0], ids[0]], intervalMs: 5_000, customFetch: fetcher,
    })).rejects.toThrow()
    await expect(probeWorkdayFirstPages({
      sourceIds: ['unknown'], intervalMs: 5_000, customFetch: fetcher,
    })).rejects.toThrow()
    await expect(probeWorkdayFirstPages({
      sourceIds: [ids[0]], intervalMs: 1_000, customFetch: fetcher,
    })).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('classifies malformed successful responses without accepting them', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      total: 'not-a-number', jobPostings: {},
    }))
    const report = await probeWorkdayFirstPages({
      sourceIds: [ids[0]], intervalMs: 5_000, customFetch: fetcher,
    })
    expect(report.results[0].outcome).toBe('invalid_response')
  })

  it('classifies a request timeout without leaking the exception', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(
      new DOMException('timed out', 'TimeoutError')
    )
    const report = await probeWorkdayFirstPages({
      sourceIds: [ids[0]], intervalMs: 5_000, customFetch: fetcher,
    })
    expect(report.results[0].outcome).toBe('timeout')
    expect(JSON.stringify(report)).not.toContain('timed out')
  })

  it('isolates an aborted tenant request and continues to the next tenant', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
      .mockResolvedValueOnce(Response.json({ total: 0, jobPostings: [] }))
    const report = await probeWorkdayFirstPages({
      sourceIds: ids, intervalMs: 5_000, customFetch: fetcher, sleep: async () => {},
    })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(report.results.map(result => result.outcome)).toEqual(['network_error', 'success'])
    expect(JSON.stringify(report)).not.toContain('aborted')
  })
})
