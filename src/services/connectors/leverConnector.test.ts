import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  LeverJobBoardConnector,
  parseLeverWorkplaceAndLocations,
} from './leverConnector'
import type { JobSource } from '../../types/source'

const TEST_LEVER_SOURCE: JobSource = {
  id: 'src-lever-spotify',
  name: 'Spotify Lever Official API',
  type: 'official_api',
  baseUrl: 'https://jobs.lever.co/spotify',
  documentationUrl: 'https://hire.lever.co/developer/documentation',
  status: 'healthy',
  lastSyncAt: new Date().toISOString(),
  syncCadenceHours: 12,
  activeListingsCount: 0,
  totalDiscoveredCount: 0,
  failureCountConsecutive: 0,
  notes: 'Unit test mock source for Spotify Lever API',
  isPermitted: true,
  requiresAuth: false,
}

describe('Lever Job Board Connector & Pipeline', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('accurately parses remote eligibility and country restrictions', () => {
    // 1. Remote India
    const indiaParsed = parseLeverWorkplaceAndLocations('remote', { location: 'Bangalore' }, 'India')
    expect(indiaParsed.workArrangement).toBe('remote')
    expect(indiaParsed.remoteEligibility).toBe('india_only')
    expect(indiaParsed.allowedCountries).toContain('India')

    // 2. Remote Worldwide
    const worldwideParsed = parseLeverWorkplaceAndLocations('remote', { location: 'Remote Worldwide' })
    expect(worldwideParsed.workArrangement).toBe('remote')
    expect(worldwideParsed.remoteEligibility).toBe('open_worldwide')

    // 3. Country restricted remote (US only)
    const usParsed = parseLeverWorkplaceAndLocations('remote', { location: 'New York, NY' }, 'United States')
    expect(usParsed.workArrangement).toBe('remote')
    expect(usParsed.remoteEligibility).toBe('restricted_regions')
    expect(usParsed.allowedCountries).toContain('United States')

    // 4. Hybrid
    const hybridParsed = parseLeverWorkplaceAndLocations('hybrid', { location: 'Stockholm' }, 'Sweden')
    expect(hybridParsed.workArrangement).toBe('hybrid')
    expect(hybridParsed.remoteEligibility).toBe('not_remote')
  })

  it('ingests technical roles from representative Lever API response', async () => {
    const mockApiResponse = [
      {
        id: '223f9722-3579-4ff2-b123-e4cc7b0c1a64',
        text: 'Associate Backend Engineer - Platform Security',
        createdAt: 1729000000000,
        workplaceType: 'remote',
        country: 'India',
        categories: {
          team: 'Engineering',
          department: 'Security',
          location: 'Bangalore',
          allLocations: ['Bangalore', 'Mumbai'],
          commitment: 'Permanent',
        },
        descriptionPlain: 'We welcome recent university graduates (2025/2026 batch) or candidates with 0-1 years of experience in Java or Go.',
        hostedUrl: 'https://jobs.lever.co/spotify/223f9722-3579-4ff2-b123-e4cc7b0c1a64',
        applyUrl: 'https://jobs.lever.co/spotify/223f9722-3579-4ff2-b123-e4cc7b0c1a64/apply',
      },
      {
        id: '999f9722-3579-4ff2-b123-e4cc7b0c1a99',
        text: 'Account Executive - Advertising Sales', // non-technical, must be filtered out
        createdAt: 1729000000000,
        workplaceType: 'onsite',
        country: 'United States',
        categories: {
          team: 'Sales',
          department: 'Revenue',
          location: 'New York, NY',
        },
        descriptionPlain: 'Sell advertising solutions.',
        hostedUrl: 'https://jobs.lever.co/spotify/999f9722-3579-4ff2-b123-e4cc7b0c1a99',
      },
    ]

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockApiResponse,
    })

    const connector = new LeverJobBoardConnector(TEST_LEVER_SOURCE, 'spotify', 'Spotify', mockFetch)
    const started = Date.now()
    const result = await connector.fetchListings()

    expect(result.itemsProcessed).toBe(2)
    expect(result.validListings.length).toBe(1)
    expect(result.errors.length).toBe(0)

    const job = result.validListings[0]
    expect(Date.parse(job.firstDiscoveredAt!)).toBeGreaterThanOrEqual(started)
    expect(Date.parse(job.firstDiscoveredAt!)).toBeLessThanOrEqual(Date.now())
    expect(result.freshListingSourceId).toBe(job.sourceId)
    expect(job.lastVerifiedAt).toBeUndefined()
    expect(job.rawMetadata?.createdAt).toBe(1729000000000)
    expect(job.id).toBe('src-lever-spotify-223f9722-3579-4ff2-b123-e4cc7b0c1a64')
    expect(job.sourceJobId).toBe('223f9722-3579-4ff2-b123-e4cc7b0c1a64')
    expect(job.employer).toBe('Spotify')
    expect(job.title).toBe('Associate Backend Engineer - Platform Security')
    expect(job.originalSourceUrl).toBe('https://jobs.lever.co/spotify/223f9722-3579-4ff2-b123-e4cc7b0c1a64')
    expect(job.employerApplyUrl).toBe('https://jobs.lever.co/spotify/223f9722-3579-4ff2-b123-e4cc7b0c1a64/apply')
    expect(job.destinationType).toBe('exact_job_page')
    expect(job.remoteEligibility).toBe('india_only')
    expect(job.eligibility?.accepts2026Grads).toBe(true)
    expect(job.isSampleData).toBe(false)
    expect(job.verificationStatus).toBe('Verified')
  })

  it('safely isolates malformed postings and eliminates duplicate IDs', async () => {
    const mockApiResponse = [
      {
        id: 'post-1001',
        text: 'Data Engineer - Core Infrastructure',
        workplaceType: 'hybrid',
        categories: { team: 'Engineering' },
        descriptionPlain: 'Requirements not specified.',
        hostedUrl: 'https://jobs.lever.co/spotify/post-1001',
      },
      // Duplicate ID
      {
        id: 'post-1001',
        text: 'Data Engineer Duplicate',
        categories: { team: 'Engineering' },
        hostedUrl: 'https://jobs.lever.co/spotify/post-1001',
      },
      // Malformed: missing title
      {
        id: 'post-1002',
        text: '',
        hostedUrl: 'https://jobs.lever.co/spotify/post-1002',
      },
      // Malformed: missing hostedUrl
      {
        id: 'post-1003',
        text: 'Software Engineer',
        hostedUrl: 'not-valid-http',
      },
    ]

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockApiResponse,
    })

    const connector = new LeverJobBoardConnector(TEST_LEVER_SOURCE, 'spotify', 'Spotify', mockFetch)
    const result = await connector.fetchListings()

    expect(result.validListings.length).toBe(1)
    expect(result.validListings[0].sourceJobId).toBe('post-1001')
    expect(result.errors.length).toBe(3) // 1 duplicate + 2 malformed
  })

  it('handles empty results and upstream server errors gracefully', async () => {
    // 1. Empty results
    const mockEmptyFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [],
    })
    const connectorEmpty = new LeverJobBoardConnector(TEST_LEVER_SOURCE, 'spotify', 'Spotify', mockEmptyFetch)
    const emptyResult = await connectorEmpty.fetchListings()
    expect(emptyResult.itemsProcessed).toBe(0)
    expect(emptyResult.validListings.length).toBe(0)

    // 2. Upstream 500 error
    const mockErrorFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    })
    const connectorErr = new LeverJobBoardConnector(TEST_LEVER_SOURCE, 'spotify', 'Spotify', mockErrorFetch)
    const errResult = await connectorErr.fetchListings()
    expect(errResult.validListings.length).toBe(0)
    expect(errResult.errors[0]).toContain('HTTP 500')
  })

  it('verifies exact posting existence via Lever single-job lookup', async () => {
    // 1. Active job (200)
    const mock200Fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 'post-1001', text: 'Data Engineer' }),
    })
    const conn1 = new LeverJobBoardConnector(TEST_LEVER_SOURCE, 'spotify', 'Spotify', mock200Fetch)
    const verif1 = await conn1.verifyListing('post-1001')
    expect(verif1.isOpen).toBe(true)
    expect(verif1.evidence).toContain('confirmed active on Lever API')

    // 2. Closed job (404)
    const mock404Fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ error: 'Not found' }),
    })
    const conn2 = new LeverJobBoardConnector(TEST_LEVER_SOURCE, 'spotify', 'Spotify', mock404Fetch)
    const verif2 = await conn2.verifyListing('post-1001')
    expect(verif2.isOpen).toBe(false)
    expect(verif2.evidence).toContain('HTTP 404')

    // 3. Rate limit / 429 - must NOT mark closed
    const mock429Fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
    })
    const conn3 = new LeverJobBoardConnector(TEST_LEVER_SOURCE, 'spotify', 'Spotify', mock429Fetch)
    const verif3 = await conn3.verifyListing('post-1001')
    expect(verif3.isOpen).toBe(true) // State preserved
    expect(verif3.evidence).toContain('Preserving last known state')
  })
})
