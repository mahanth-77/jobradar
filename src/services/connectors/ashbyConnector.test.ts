import { describe, it, expect } from 'vitest'
import {
  AshbyJobBoardConnector,
  parseAshbyWorkplaceAndLocations,
  normalizeAshbyEmploymentType,
} from './ashbyConnector'
import type { JobSource } from '../../types/source'

describe('AshbyJobBoardConnector', () => {
  const dummySource: JobSource = {
    id: 'src-ashby-linear',
    name: 'Linear Ashby Board',
    type: 'official_api',
    baseUrl: 'https://jobs.ashbyhq.com/linear',
    status: 'healthy',
    lastSyncAt: null,
    syncCadenceHours: 12,
    activeListingsCount: 0,
    totalDiscoveredCount: 0,
    failureCountConsecutive: 0,
    isPermitted: true,
    requiresAuth: false,
    notes: 'Linear official Ashby jobs',
  }

  it('normalizes work arrangement and remote eligibility correctly', () => {
    // 1. Worldwide remote
    const res1 = parseAshbyWorkplaceAndLocations('Remote', true, 'Remote - Worldwide')
    expect(res1.workArrangement).toBe('remote')
    expect(res1.remoteEligibility).toBe('open_worldwide')
    expect(res1.allowedCountries).toContain('India')

    // 2. India remote
    const res2 = parseAshbyWorkplaceAndLocations('Remote', true, 'Bengaluru, India')
    expect(res2.workArrangement).toBe('remote')
    expect(res2.remoteEligibility).toBe('india_only')
    expect(res2.allowedCountries).toContain('India')

    // 3. On-site London
    const res3 = parseAshbyWorkplaceAndLocations('InOffice', false, 'London, UK')
    expect(res3.workArrangement).toBe('on_site')
    expect(res3.remoteEligibility).toBe('not_remote')
  })

  it('normalizes employment types accurately', () => {
    expect(normalizeAshbyEmploymentType('Internship')).toBe('internship')
    expect(normalizeAshbyEmploymentType('Graduate Program')).toBe('graduate_program')
    expect(normalizeAshbyEmploymentType('FullTime')).toBe('full_time')
    expect(normalizeAshbyEmploymentType(undefined)).toBe('full_time')
  })

  it('fetches and maps Ashby jobs to JobRadar listings accurately', async () => {
    const mockPayload = {
      apiVersion: '1.0',
      jobs: [
        {
          id: 'ashby-job-01',
          title: 'Graduate Software Engineer - Backend',
          department: 'Engineering',
          team: 'Core Platform',
          employmentType: 'FullTime',
          location: 'Bengaluru, India',
          workplaceType: 'Hybrid',
          isRemote: false,
          jobUrl: 'https://jobs.ashbyhq.com/linear/ashby-job-01',
          applyUrl: 'https://jobs.ashbyhq.com/linear/ashby-job-01/application',
          descriptionPlain: 'Looking for 2026 graduates or freshers with 0-1 YOE in Java and Node.js.',
          publishedAt: '2026-10-18T10:00:00Z',
        },
      ],
    }

    const mockFetch = async () =>
      new Response(JSON.stringify(mockPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })

    const connector = new AshbyJobBoardConnector(
      dummySource,
      'linear',
      'Linear',
      mockFetch as unknown as typeof fetch
    )

    const started = Date.now()
    const scanResult = await connector.fetchListings()
    expect(scanResult.errors).toHaveLength(0)
    expect(scanResult.validListings).toHaveLength(1)

    const job = scanResult.validListings[0]
    expect(Date.parse(job.firstDiscoveredAt!)).toBeGreaterThanOrEqual(started)
    expect(Date.parse(job.firstDiscoveredAt!)).toBeLessThanOrEqual(Date.now())
    expect(scanResult.freshListingSourceId).toBe(job.sourceId)
    expect(job.lastVerifiedAt).toBeUndefined()
    expect(job.rawMetadata?.publishedAt).toBe('2026-10-18T10:00:00Z')
    expect(job.title).toBe('Graduate Software Engineer - Backend')
    expect(job.employer).toBe('Linear')
    expect(job.location).toBe('Bengaluru, India')
    expect(job.destinationType).toBe('exact_job_page')
    expect(job.employerApplyUrl).toBe('https://jobs.ashbyhq.com/linear/ashby-job-01/application')
    expect(job.allowedCountries).toContain('India')
    expect(job.eligibility?.accepts2026Grads).toBe(true)
  })

  it('handles Ashby API errors cleanly without throwing unhandled exceptions', async () => {
    const errorFetch = async () =>
      new Response('Internal Server Error', { status: 500 })

    const connector = new AshbyJobBoardConnector(
      dummySource,
      'linear',
      'Linear',
      errorFetch as unknown as typeof fetch
    )

    const scanResult = await connector.fetchListings()
    expect(scanResult.errors.length).toBeGreaterThan(0)
    expect(scanResult.validListings).toHaveLength(0)
  })
})
