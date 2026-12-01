import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import canonicalInventory from '../data/canonicalCompanyInventory.json'
import { AshbyJobBoardConnector } from '../services/connectors/ashbyConnector'
import { GreenhouseJobBoardConnector } from '../services/connectors/greenhouseConnector'
import { LeverJobBoardConnector } from '../services/connectors/leverConnector'
import { SmartRecruitersJobBoardConnector } from '../services/connectors/smartRecruitersConnector'
import { createConnectorForSource, EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'
import { jobRepository } from '../services/storage/jobRepository'
import { measureWorkday } from './measureWorkday'

vi.mock(import('../services/registry/sourceRegistry'), async importOriginal => {
  const registry = await importOriginal()
  return { ...registry, createConnectorForSource: vi.fn(registry.createConnectorForSource) }
})

const originalRegistryLength = EMPLOYER_SOURCE_REGISTRY.length
const sha = 'a'.repeat(40)

afterEach(() => {
  EMPLOYER_SOURCE_REGISTRY.splice(originalRegistryLength)
  vi.clearAllMocks()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('rejects an unpinned observation before starting any requests', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await expect(measureWorkday('master')).rejects.toThrow('Expected a full commit SHA')
  expect(fetch).not.toHaveBeenCalled()
  expect(createConnectorForSource).not.toHaveBeenCalled()
})

it('rejects a duplicate canonical record before making requests', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const original = canonicalInventory[0]
  canonicalInventory[0] = canonicalInventory[1]
  try {
    await expect(measureWorkday(sha)).rejects.toThrow('Canonical coverage preflight failed')
    expect(fetch).not.toHaveBeenCalled()
    expect(createConnectorForSource).not.toHaveBeenCalled()
  } finally {
    canonicalInventory[0] = original
  }
})

it('reports aggregate Workday behavior without writing production data', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-01T00:00:00Z') })
  vi.spyOn(Math, 'random').mockReturnValue(0)

  const verifiedWorkday = EMPLOYER_SOURCE_REGISTRY.filter(source => source.platform === 'workday' && source.verifiedWorking)
  const fixture = {
    ...verifiedWorkday[0],
    id: 'supplemental-workday-test',
    companyName: 'Supplemental fixture',
    workdayConfig: { tenant: 'supplemental-fixture', host: 'wd5', site: 'External' },
  }
  EMPLOYER_SOURCE_REGISTRY.push(fixture, {
    ...fixture,
    id: 'unverified-workday-test',
    verifiedWorking: false,
    workdayConfig: { ...fixture.workdayConfig, tenant: 'unverified-fixture' },
  })
  const expectedSources = [...verifiedWorkday, fixture]
  const nonWorkdayScans = [
    vi.spyOn(GreenhouseJobBoardConnector.prototype, 'fetchListings'),
    vi.spyOn(LeverJobBoardConnector.prototype, 'fetchListings'),
    vi.spyOn(AshbyJobBoardConnector.prototype, 'fetchListings'),
    vi.spyOn(SmartRecruitersJobBoardConnector.prototype, 'fetchListings'),
  ]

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
  const inventoryBefore = JSON.stringify(canonicalInventory)
  const privatePosting = { title: 'Software Engineer', externalPath: '/job/private-fixture' }
  const limited = (seconds: string) => new Response(null, { status: 429, headers: { 'Retry-After': seconds } })
  let longCooldownStarted = false
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const url = new URL(String(input))
    if (url.hostname.startsWith('supplemental-fixture.')) return new Response(null, { status: 503 })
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

  const onProgress = vi.fn()
  const pending = measureWorkday(sha, onProgress)
  const [report] = await Promise.all([pending, vi.runAllTimersAsync()])

  expect(onProgress.mock.calls).toEqual([
    ...Array.from({ length: expectedSources.length + 1 }, (_, completed) =>
      ['collecting', completed, expectedSources.length]),
    ['validating report', expectedSources.length, expectedSources.length],
  ])
  expect(report.commit).toBe(sha)
  expect(report.totalCanonicalCompanies).toBe(452)
  expect(JSON.stringify(canonicalInventory)).toBe(inventoryBefore)
  expect(report.expectedWorkdaySources).toBe(expectedSources.length)
  expect(report.workdaySourcesChecked).toBe(expectedSources.length)
  expect(vi.mocked(createConnectorForSource).mock.calls.map(([source]) => source)).toEqual(expectedSources)
  for (const scan of nonWorkdayScans) expect(scan).not.toHaveBeenCalled()
  const expectedBoards = expectedSources.map(source => {
    const [tenant, host, site] = source.boardToken.split(':')
    const config = source.workdayConfig ?? { tenant, host, site }
    return `https://${config.tenant}.${config.host}.myworkdayjobs.com/wday/cxs/${config.tenant}/${config.site}/jobs`
  })
  expect(new Set(fetch.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => String(url))))
    .toEqual(new Set(expectedBoards))
  expect(fetch.mock.calls.every(([url]) => new URL(String(url)).hostname.endsWith('.myworkdayjobs.com'))).toBe(true)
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
  expect(report.workdaySourceOutcomes).toEqual({
    canonical: { success: verifiedWorkday.length - 2, partial_failure: 1, failed: 1 },
    supplemental: { success: 0, partial_failure: 0, failed: 1 },
  })
  expect(JSON.stringify(report)).not.toMatch(/private-fixture|Software Engineer|https:\/\/|Broadcom/)
  for (const write of persistence) expect(write).not.toHaveBeenCalled()
  expect(snapshot()).toEqual(before)
})
