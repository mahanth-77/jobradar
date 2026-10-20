import { describe, it, expect } from 'vitest'
import {
  WorkdayConnector,
  parseWorkdayLocations,
  normalizeWorkdayEmploymentType,
} from './workdayConnector'
import type { JobSource } from '../../types/source'

describe('WorkdayConnector', () => {
  const dummySource: JobSource = {
    id: 'src-workday-adobe',
    name: 'Adobe Workday Portal',
    type: 'official_api',
    baseUrl: 'https://adobe.wd5.myworkdayjobs.com/wday/cxs/adobe/external_experienced',
    status: 'healthy',
    lastSyncAt: null,
    syncCadenceHours: 12,
    activeListingsCount: 0,
    totalDiscoveredCount: 0,
    failureCountConsecutive: 0,
    isPermitted: true,
    requiresAuth: false,
    notes: 'Adobe official Workday CXS API',
  }

  it('normalizes work arrangement and remote eligibility correctly', () => {
    // 1. Remote role in India
    const res1 = parseWorkdayLocations('Bengaluru, Karnataka, India (Remote)')
    expect(res1.workArrangement).toBe('remote')
    expect(res1.remoteEligibility).toBe('india_only')
    expect(res1.allowedCountries).toContain('India')

    // 2. Hybrid role in US
    const res2 = parseWorkdayLocations('San Jose, California (Hybrid)')
    expect(res2.workArrangement).toBe('hybrid')
    expect(res2.remoteEligibility).toBe('not_remote')
    expect(res2.allowedCountries).toContain('United States')

    // 3. On-site role
    const res3 = parseWorkdayLocations('Bengaluru, Karnataka, India')
    expect(res3.workArrangement).toBe('on_site')
    expect(res3.remoteEligibility).toBe('not_remote')
    expect(res3.allowedCountries).toContain('India')
  })

  it('normalizes employment types accurately', () => {
    expect(normalizeWorkdayEmploymentType('Software Engineer Intern')).toBe('internship')
    expect(normalizeWorkdayEmploymentType('University Graduate Software Engineer')).toBe('graduate_program')
    expect(normalizeWorkdayEmploymentType('Software Engineer II')).toBe('full_time')
    expect(normalizeWorkdayEmploymentType('Software Engineer', 'Full time')).toBe('full_time')
  })

  it('fetches, parses, and classifies Workday listings accurately', async () => {
    const mockListPayload = {
      total: 2,
      jobPostings: [
        {
          title: 'Software Development Engineer',
          externalPath: '/job/Bengaluru/Software-Development-Engineer_R12345',
          locationsText: 'Bengaluru, Karnataka, India',
          postedOn: 'Posted 2 Days Ago',
          bulletFields: ['R12345'],
        },
        {
          title: 'Senior Financial Analyst', // Non-software role, should be skipped
          externalPath: '/job/San-Jose/Senior-Financial-Analyst_R99999',
          locationsText: 'San Jose, CA',
          postedOn: 'Posted 5 Days Ago',
          bulletFields: ['R99999'],
        },
      ],
    }

    const mockDetailPayload = {
      jobPostingInfo: {
        id: 'R12345',
        title: 'Software Development Engineer',
        jobDescription: '<p>Join our team! Requirements: Bachelor degree in Computer Science, 0-2 years of experience with Java, Spring Boot, or React.</p>',
        location: 'Bengaluru, India',
        postedOn: 'Posted 2 Days Ago',
        timeType: 'Full time',
      },
    }

    const mockFetch = async (url: string | URL | Request) => {
      const urlStr = String(url)
      if (urlStr.includes('/jobs')) {
        return new Response(JSON.stringify(mockListPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (urlStr.includes('/job/Bengaluru/Software-Development-Engineer_R12345')) {
        return new Response(JSON.stringify(mockDetailPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response('Not found', { status: 404 })
    }

    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external_experienced',
      employerName: 'Adobe',
      customFetch: mockFetch as unknown as typeof fetch,
    })

    const scanResult = await connector.fetchListings()
    expect(scanResult.errors).toHaveLength(0)
    expect(scanResult.itemsProcessed).toBe(2)
    // Only the software engineering role should be ingested
    expect(scanResult.validListings).toHaveLength(1)

    const job = scanResult.validListings[0]
    expect(job.title).toBe('Software Development Engineer')
    expect(job.employer).toBe('Adobe')
    expect(job.sourceJobId).toBe('R12345')
    expect(job.allowedCountries).toContain('India')
    expect(job.originalSourceUrl).toContain('adobe.wd5.myworkdayjobs.com/en-US/external_experienced/job/Bengaluru/Software-Development-Engineer_R12345')
    expect(job.employerApplyUrl).toContain('/apply')
    expect(job.eligibility?.acceptsFreshers).toBe(true)
    expect(job.tags).toContain('Java / Spring')
  })

  it('handles HTTP error responses cleanly without throwing exceptions', async () => {
    const errorFetch = async () => new Response('Internal Server Error', { status: 500, statusText: 'Internal Server Error' })

    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external_experienced',
      employerName: 'Adobe',
      customFetch: errorFetch as unknown as typeof fetch,
    })

    const scanResult = await connector.fetchListings()
    expect(scanResult.errors.length).toBeGreaterThan(0)
    expect(scanResult.validListings).toHaveLength(0)
  })

  it('checks health accurately via CXS API probe', async () => {
    const okFetch = async () => new Response(JSON.stringify({ total: 1, jobPostings: [] }), { status: 200 })
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external_experienced',
      employerName: 'Adobe',
      customFetch: okFetch as unknown as typeof fetch,
    })

    const health = await connector.checkHealth()
    expect(health.healthy).toBe(true)
    expect(health.message).toContain('1 total requisitions')
  })

  it('rejects soft-200 non-JSON or HTML responses in checkHealth', async () => {
    // Some anti-bot or captive portals return HTTP 200 with HTML login/challenge page
    const htmlFetch = async () =>
      new Response('<!DOCTYPE html><html><body>Please verify you are human</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })

    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external_experienced',
      employerName: 'Adobe',
      customFetch: htmlFetch as unknown as typeof fetch,
    })

    const health = await connector.checkHealth()
    expect(health.healthy).toBe(false)
    expect(health.message).toContain('invalid or non-JSON response')
  })

  it('paginates across multiple pages within bounded limits and increments offset', async () => {
    const requestedOffsets: number[] = []

    const mockMultiPageFetch = async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url)
      if (urlStr.endsWith('/jobs')) {
        const body = JSON.parse((init?.body as string) || '{}')
        requestedOffsets.push(body.offset)

        if (body.offset === 0) {
          return new Response(
            JSON.stringify({
              total: 120,
              jobPostings: [
                {
                  title: 'Backend Engineer Page 1',
                  externalPath: '/job/p1_001',
                  locationsText: 'Bengaluru, India',
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        } else if (body.offset === 1) {
          return new Response(
            JSON.stringify({
              total: 120,
              jobPostings: [
                {
                  title: 'Full Stack Engineer Page 2',
                  externalPath: '/job/p2_002',
                  locationsText: 'Bengaluru, India',
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }

        return new Response(
          JSON.stringify({
            total: 120,
            jobPostings: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }

      // Individual job detail requests
      return new Response(
        JSON.stringify({
          jobPostingInfo: {
            title: 'Sample Software Engineer',
            jobDescription: '<p>Backend software development 0-2 years.</p>',
            location: 'Bengaluru, India',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external_experienced',
      employerName: 'Adobe',
      maxResults: 50,
      customFetch: mockMultiPageFetch as unknown as typeof fetch,
    })

    const result = await connector.fetchListings()
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(2)
    expect(requestedOffsets).toEqual([0, 1, 2])
    expect(result.validListings).toHaveLength(2)
  })
})

