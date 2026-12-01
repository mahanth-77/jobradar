import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { jobRepository } from '../services/storage/jobRepository'
import { measureWorkday } from './measureWorkday'

const sha = 'a'.repeat(40)

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('rejects an unpinned observation before starting any requests', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await expect(measureWorkday('master')).rejects.toThrow('Expected a full commit SHA')
  expect(fetch).not.toHaveBeenCalled()
})

it('reports aggregate Workday behavior without writing production data', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-01T00:00:00Z') })
  vi.spyOn(Math, 'random').mockReturnValue(0)

  const persistence = [
    vi.spyOn(jobRepository, 'loadRemoteCatalog'),
    vi.spyOn(jobRepository, 'upsertJobs'),
    vi.spyOn(jobRepository, 'recordScan'),
    vi.spyOn(jobRepository, 'updateSourceStats'),
    vi.spyOn(Storage.prototype, 'setItem'),
    vi.spyOn(Storage.prototype, 'removeItem'),
    vi.spyOn(Storage.prototype, 'clear'),
  ]
  const snapshot = () => [
    'public/data/latest-jobs.json', 'public/data/latest-manifest.json',
    'public/data/latest-digest.json', 'public/data/latest-digest.md',
    'public/data/canonicalCompanyInventory.json', 'src/data/canonicalCompanyInventory.json',
  ].map(file => createHash('sha256').update(readFileSync(file)).digest('hex'))
  const before = snapshot()
  const privatePosting = { title: 'Software Engineer', externalPath: '/job/private-fixture' }
  const limited = (seconds: string) => new Response(null, { status: 429, headers: { 'Retry-After': seconds } })
  let longCooldownStarted = false
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const url = new URL(String(input))
    if (!url.hostname.endsWith('.myworkdayjobs.com')) {
      return new Response(null, { status: 503 })
    }
    if (url.hostname.startsWith('broadcom.')) return limited('1')
    if (url.hostname.startsWith('nvidia.')) {
      if (!longCooldownStarted) {
        longCooldownStarted = true
        return limited('125')
      }
      if (JSON.parse(String(init?.body)).offset > 0) return limited('1')
      return Response.json({ total: 2, jobPostings: [privatePosting] })
    }
    if (url.hostname.startsWith('adobe.')) {
      if (init?.method !== 'POST') return limited('1')
      return Response.json({ total: 1, jobPostings: [privatePosting] })
    }
    return Response.json({ total: 0, jobPostings: [] })
  })
  vi.stubGlobal('fetch', fetch)

  const pending = measureWorkday(sha)
  const [report] = await Promise.all([pending, vi.runAllTimersAsync()])

  expect(report.commit).toBe(sha)
  expect(report.canonical.totalCanonicalCompanies).toBe(452)
  expect(report.canonicalTerminalListing429).toEqual({
    firstPage: 1, laterPage: 1, failed: 1, partialFailure: 1,
  })
  expect(report.workday.requests.firstPage).toMatchObject({ exhausted: 1 })
  expect(report.workday.requests.laterPage).toEqual({ started: 4, rateLimited: 4, exhausted: 1 })
  expect(report.workday.requests.detail).toEqual({ started: 5, rateLimited: 4, exhausted: 1 })
  expect(report.workday.cooldownTimerArms).toBeGreaterThan(0)
  expect(report.workday.cooldownTimerDelayMs).toBeGreaterThanOrEqual(125_000)
  expect(report.workday.attemptTimeouts).toBeGreaterThan(0)
  expect(report.workday.queuedDeadlineExpirationsDuringCooldown).toBeGreaterThan(0)
  expect(report.workdaySourceOutcomes.partial_failure).toBe(1)
  expect(JSON.stringify(report)).not.toMatch(/private-fixture|Software Engineer|https:\/\/|Broadcom/)
  for (const write of persistence) expect(write).not.toHaveBeenCalled()
  expect(snapshot()).toEqual(before)
})
