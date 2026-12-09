import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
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

  it('preserves distinct Motorola requisitions when listings repeat the same location bullet', async () => {
    const fetchFn: typeof fetch = async (_url, init) => Response.json(init?.method === 'POST'
      ? { total: 2, jobPostings: [
        { title: 'Backend Engineer', externalPath: '/job/Illinois-Remote-Work/Backend-Engineer_R66537', bulletFields: ['Illinois Remote Work'] },
        { title: 'Systems Engineer', externalPath: '/job/Illinois-Remote-Work/Systems-Engineer_R65811', bulletFields: ['Illinois Remote Work'] },
      ] }
      : {})
    const connector = new WorkdayConnector({
      tenant: 'motorolasolutions', host: 'wd5', site: 'Careers', employerName: 'Motorola Solutions',
      sourceInfo: { ...dummySource, id: 'src-wd-motorola-solutions' }, customFetch: fetchFn,
    })

    const { validListings } = await connector.fetchListings()

    expect(validListings.map(job => job.sourceJobId)).toEqual(['R66537', 'R65811'])
    expect(new Set(validListings.map(job => job.id)).size).toBe(2)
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

    const started = Date.now()
    const scanResult = await connector.fetchListings()
    expect(scanResult.errors).toHaveLength(0)
    expect(scanResult.itemsProcessed).toBe(2)
    // Only the software engineering role should be ingested
    expect(scanResult.validListings).toHaveLength(1)

    const job = scanResult.validListings[0]
    expect(Date.parse(job.firstDiscoveredAt!)).toBeGreaterThanOrEqual(started)
    expect(Date.parse(job.firstDiscoveredAt!)).toBeLessThanOrEqual(Date.now())
    expect(scanResult.freshListingSourceId).toBe(job.sourceId)
    expect(job.lastVerifiedAt).toBeUndefined()
    expect(job.originalPostingDate).toBeUndefined()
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
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.errors.some(error => error.includes('exceeds unique retrieved'))).toBe(true)
    expect(result.itemsProcessed).toBe(2)
    expect(requestedOffsets).toEqual([0, 1, 2])
    expect(result.validListings).toHaveLength(2)
  })

  const page = (titles: string[], total: number) =>
    new Response(
      JSON.stringify({
        total,
        jobPostings: titles.map((title, i) => ({
          title,
          externalPath: `/job/${title.replace(/\s+/g, '-')}-${i}`,
          locationsText: 'Bengaluru, India',
        })),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )

  it('does not mark a below-cap Workday scan incomplete', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => page(['Software Engineer'], 1)) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(1)
  })

  it('treats a Workday scan exactly at the cap as complete when the provider total matches', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 2,
      customFetch: (async () => page(['Software Engineer', 'Backend Engineer'], 2)) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(2)
  })

  it('marks a Workday scan incomplete when the provider total exceeds the safety cap', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 2,
      customFetch: (async () => page(['Software Engineer', 'Backend Engineer'], 5)) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.errors.some(error => error.includes('exceeds unique retrieved'))).toBe(true)
    expect(result.itemsProcessed).toBe(2)
    expect(result.validListings.length).toBeGreaterThan(0)
  })

  it('instantiates and validates newly automated representative Workday employers Intel, Broadridge, and KLA', async () => {
    const mockWorkdayFetch = vi.fn().mockImplementation((_url: string, opts?: any) => {
      if (opts?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            total: 1,
            jobPostings: [
              {
                title: 'Software Engineer - AI Tools',
                externalPath: '/job/Bengaluru/Software-Engineer-AI-Tools_JR998877',
                locationsText: 'Bengaluru, Karnataka, India',
                bulletFields: ['JR998877'],
              },
            ],
          }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          jobPostingInfo: {
            title: 'Software Engineer - AI Tools',
            jobDescription: '<p>Open to recent graduates with strong Python and C++ fundamentals.</p>',
            location: 'Bengaluru, Karnataka, India',
          },
        }),
      })
    })

    // Intel test
    const intelConnector = new WorkdayConnector({
      sourceInfo: { ...dummySource, id: 'src-wd-intel', name: 'Intel (WORKDAY)' },
      tenant: 'intel',
      host: 'wd1',
      site: 'External',
      employerName: 'Intel',
      customFetch: mockWorkdayFetch as unknown as typeof fetch,
    })
    const intelResult = await intelConnector.fetchListings()
    expect(intelResult.errors).toHaveLength(0)
    expect(intelResult.validListings.length).toBe(1)
    expect(intelResult.validListings[0].employer).toBe('Intel')
    expect(intelResult.validListings[0].location).toContain('Bengaluru')
    expect(intelResult.validListings[0].id).toBe('job-workday-src-wd-intel:JR998877')

    // Broadridge test
    const broadridgeConnector = new WorkdayConnector({
      sourceInfo: { ...dummySource, id: 'src-wd-broadridge', name: 'Broadridge (WORKDAY)' },
      tenant: 'broadridge',
      host: 'wd5',
      site: 'Careers',
      employerName: 'Broadridge',
      customFetch: mockWorkdayFetch as unknown as typeof fetch,
    })
    const broadridgeResult = await broadridgeConnector.fetchListings()
    expect(broadridgeResult.errors).toHaveLength(0)
    expect(broadridgeResult.validListings.length).toBe(1)
    expect(broadridgeResult.validListings[0].employer).toBe('Broadridge')

    // KLA test
    const klaConnector = new WorkdayConnector({
      sourceInfo: { ...dummySource, id: 'src-wd-kla', name: 'KLA (WORKDAY)' },
      tenant: 'kla',
      host: 'wd1',
      site: 'Search',
      employerName: 'KLA',
      customFetch: mockWorkdayFetch as unknown as typeof fetch,
    })
    const klaResult = await klaConnector.fetchListings()
    expect(klaResult.errors).toHaveLength(0)
    expect(klaResult.validListings.length).toBe(1)
    expect(klaResult.validListings[0].employer).toBe('KLA')
  })

  it('marks a Workday scan incomplete when the provider total is missing at the safety cap', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 2,
      customFetch: (async () =>
        new Response(
          JSON.stringify({
            jobPostings: [
              { title: 'Software Engineer', externalPath: '/job/a', locationsText: 'Bengaluru' },
              { title: 'Backend Engineer', externalPath: '/job/b', locationsText: 'Bengaluru' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(2)
    expect(result.validListings.length).toBeGreaterThan(0)
  })

  it('treats a genuine empty Workday board as complete', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => page([], 0)) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(0)
  })

  it('marks a short Workday page incomplete when total exceeds the retrieved count', async () => {
    let calls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => {
        calls++
        return calls === 1 ? page(['Software Engineer'], 5) : page([], 5)
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(1)
    expect(result.validListings.length).toBe(1)
  })

  it('marks an empty Workday page incomplete when total exceeds the retrieved count', async () => {
    let calls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => {
        calls++
        return calls === 1 ? page(['Software Engineer'], 5) : page([], 5)
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(1)
    expect(result.validListings.length).toBe(1)
  })

  it('treats a short Workday page as complete when total equals the retrieved count', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => page(['Software Engineer', 'Backend Engineer'], 2)) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(2)
  })

  it('marks a short Workday page incomplete when total is missing', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () =>
        new Response(JSON.stringify({ jobPostings: [{ title: 'Software Engineer', externalPath: '/a', locationsText: 'Bengaluru' }] }), { status: 200 })) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.validListings.length).toBe(1)
  })

  it('marks an empty Workday page incomplete when total is missing', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => new Response(JSON.stringify({ jobPostings: [] }), { status: 200 })) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
  })

  it('does not let a smaller later Workday total erase an earlier larger total', async () => {
    let calls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => {
        calls++
        const payload = calls === 1
          ? { total: 5, jobPostings: [{ title: 'Software Engineer', externalPath: '/a', locationsText: 'Bengaluru' }] }
          : { total: 1, jobPostings: [] }
        return new Response(JSON.stringify(payload), { status: 200 })
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(1)
    expect(result.errors.join(' ')).toContain('page=2, offset=1, reportedTotal=1, baselineTotal=5')
  })

  it('uses a larger later Workday total when judging completeness', async () => {
    let calls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => {
        calls++
        const payload = calls === 1
          ? { total: 1, jobPostings: [{ title: 'Software Engineer', externalPath: '/a', locationsText: 'Bengaluru' }, { title: 'Backend Engineer', externalPath: '/b', locationsText: 'Bengaluru' }] }
          : { total: 2, jobPostings: [] }
        return new Response(JSON.stringify(payload), { status: 200 })
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.itemsProcessed).toBe(2)
  })

  it('ignores zero totals returned by Workday after the first page', async () => {
    const requestedOffsets: number[] = []
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async (_url: string | URL | Request, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) as { offset?: number } : {}
        if (!String(_url).endsWith('/jobs')) return new Response('{}', { status: 200 })
        const offset = body.offset ?? 0
        requestedOffsets.push(offset)
        const payload = {
          total: offset === 0 ? 3 : 0,
          jobPostings: [{
            title: 'Software Engineer',
            externalPath: `/job/engineer-${offset}`,
            locationsText: 'Bengaluru, India',
          }],
        }
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(requestedOffsets).toEqual([0, 1, 2])
    expect(result.itemsProcessed).toBe(3)
    expect(result.retrievalIncomplete).not.toBe(true)
  })

  it.each([
    { laterTotal: 2, expectedIncomplete: false },
    { laterTotal: 1, expectedIncomplete: true },
  ])('validates a later total of $laterTotal after an initial zero with postings', async ({ laterTotal, expectedIncomplete }) => {
    const requestedOffsets: number[] = []
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async (_url: string | URL | Request, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) as { offset?: number } : {}
        if (!String(_url).endsWith('/jobs')) return new Response('{}', { status: 200 })
        const offset = body.offset ?? 0
        requestedOffsets.push(offset)
        const payload = offset === 0
          ? { total: 0, jobPostings: [{ title: 'Software Engineer', externalPath: '/job/a', locationsText: 'Bengaluru, India' }] }
          : { total: laterTotal, jobPostings: [{ title: 'Backend Engineer', externalPath: '/job/b', locationsText: 'Bengaluru, India' }] }
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(requestedOffsets).toEqual([0, 1])
    expect(result.itemsProcessed).toBe(2)
    expect(result.validListings).toHaveLength(2)
    expect(result.retrievalIncomplete === true).toBe(expectedIncomplete)
    if (expectedIncomplete) {
      expect(result.errors.join(' ')).toContain('provider total 1 is less than unique retrieved 2')
    } else {
      expect(result.errors).toEqual([])
    }
  })

  it('marks retrieval incomplete when Workday returns postings with zero totals and never supplies a valid total', async () => {
    const requestedOffsets: number[] = []
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async (_url: string | URL | Request, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) as { offset?: number } : {}
        if (!String(_url).endsWith('/jobs')) return new Response('{}', { status: 200 })
        const offset = body.offset ?? 0
        requestedOffsets.push(offset)
        const payload = offset < 2
          ? { total: 0, jobPostings: [{ title: 'Software Engineer', externalPath: `/job/engineer-${offset}`, locationsText: 'Bengaluru, India' }] }
          : { total: 0, jobPostings: [] }
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(requestedOffsets).toEqual([0, 1, 2])
    expect(result.itemsProcessed).toBe(2)
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.errors.join(' ')).toContain('provider total is missing or invalid')
  })

  it('marks a Workday scan incomplete when a valid total is followed by an invalid total', async () => {
    let calls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => {
        calls++
        const payload = calls === 1
          ? { total: 3, jobPostings: [{ title: 'Software Engineer', externalPath: '/a', locationsText: 'Bengaluru' }] }
          : { total: 'bad', jobPostings: [] }
        return new Response(JSON.stringify(payload), { status: 200 })
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
  })

  it('dedupes Workday postings by externalPath when judging completeness', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () =>
        new Response(JSON.stringify({
          total: 2,
          jobPostings: [
            { title: 'Software Engineer', externalPath: '/same', locationsText: 'Bengaluru' },
            { title: 'Software Engineer', externalPath: '/same', locationsText: 'Bengaluru' },
          ],
        }), { status: 200 })) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.itemsProcessed).toBe(1)
    expect(result.retrievalIncomplete).toBe(true)
  })

  it('sends an empty Workday searchText so titles without software can be retrieved', async () => {
    let body: { searchText?: string } = {}
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      customFetch: (async (_url: string, init?: RequestInit) => {
        if (init?.body) body = JSON.parse(String(init.body))
        return page(['Backend Engineer'], 1)
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(body.searchText).toBe('')
    expect(result.validListings.map(job => job.title)).toContain('Backend Engineer')
  })

  it('accepts genuine software titles that do not contain the word software', async () => {
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      customFetch: (async () => page([
        'Backend Engineer',
        'Application Security Engineer',
        'Database Engineer',
        'Sales Engineer',
      ], 4)) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    const titles = result.validListings.map(job => job.title)
    expect(titles).toContain('Backend Engineer')
    expect(titles).toContain('Application Security Engineer')
    expect(titles).toContain('Database Engineer')
    expect(titles).not.toContain('Sales Engineer')
  })

  it('keeps a Workday result above the 500-result cap incomplete', async () => {
    let call = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 500,
      customFetch: (async () => {
        call++
        return page(Array.from({ length: 20 }, (_, i) => `Software Engineer ${call}-${i}`), 501)
      }) as unknown as typeof fetch,
    })
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(500)
    expect(result.validListings.length).toBeGreaterThan(0)
  })
  it('reports cancellation during the final detail request', async () => {
    const controller = new AbortController()
    const fetchFn = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({
        total: 1,
        jobPostings: [{ title: 'Software Engineer', externalPath: '/job/engineer_R1', bulletFields: ['R1'] }],
      }))
      .mockImplementationOnce(async (_url, init) => {
        const signal = init?.signal
        if (signal !== controller.signal) throw new Error('Missing attempt signal')
        return new Promise<Response>((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
          controller.abort(new Error('detail deadline'))
        })
      })
    const connector = new WorkdayConnector({
      sourceInfo: dummySource, tenant: 'fixture', host: 'wd1', site: 'jobs',
      employerName: 'Fixture', customFetch: fetchFn,
    })

    const result = await connector.fetchListings(undefined, controller.signal)
    expect(fetchFn).toHaveBeenCalledTimes(2)
    expect(result.itemsProcessed).toBe(1)
    expect(result.errors).toContain('Error executing Workday scan: detail deadline')
    expect(result.validListings).toHaveLength(0)
  })

  it('retries Workday page requests after HTTP 429 and recovers without marking the scan incomplete', async () => {
    let listingCalls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async (input: string | URL | Request) => {
        if (String(input).endsWith('/jobs')) listingCalls++
        if (listingCalls === 1) {
          return new Response('rate limited', {
            status: 429,
            headers: { 'Retry-After': '0' },
          })
        }
        return page(['Software Engineer'], 1)
      }) as unknown as typeof fetch,
    })

    const result = await connector.fetchListings()
    expect(result.freshListingSourceId).toBeUndefined()
    expect(listingCalls).toBe(2)
    expect(result.errors).toHaveLength(0)
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.validListings.map(job => job.title)).toContain('Software Engineer')
  })
  it('does not retry a first-page 429 in the read-only canary', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
      const { WorkdayCanaryScheduler } = await import('./workdayCanaryScheduler')
      const scheduler = new WorkdayCanaryScheduler('global', 10)
      const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
        new Response('rate limited', { status: 429, headers: { 'Retry-After': '0' } })
      )
      const connector = new WorkdayConnector({
        sourceInfo: dummySource,
        tenant: 'adobe',
        host: 'wd5',
        site: 'external',
        employerName: 'Adobe',
        maxResults: 10,
        customFetch: fetchFn,
        canaryScheduler: scheduler,
      })

      const pending = connector.fetchListings()
      await vi.runAllTimersAsync()
      const result = await pending

      expect(fetchFn).toHaveBeenCalledTimes(1)
      expect(result.errors).toContain('Workday API returned HTTP 429 on page 1 (offset: 0)')
      expect(result.validListings).toHaveLength(0)
      expect(scheduler.summary()).toMatchObject({ started: 1, completed: 1, http429: 1 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('bounds retries when Workday continues returning HTTP 429', async () => {
    let calls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async () => {
        calls++
        return new Response('rate limited', {
          status: 429,
          headers: { 'Retry-After': '0' },
        })
      }) as unknown as typeof fetch,
    })

    const result = await connector.fetchListings()
    expect(calls).toBe(4)
    expect(result.errors).toContain('Workday API returned HTTP 429 on page 1 (offset: 0)')
    expect(result.validListings).toHaveLength(0)
  })



  describe('Retry-After timing', () => {
    beforeEach(() => {
      vi.resetModules()
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
      vi.spyOn(Math, 'random').mockReturnValue(0)
    })

    afterEach(() => {
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    async function makeConnector(customFetch: typeof fetch, requestMinIntervalMs = 0) {
      const { WorkdayConnector } = await import('./workdayConnector')
      return new WorkdayConnector({
        sourceInfo: dummySource,
        tenant: 'fixture',
        host: 'wd1',
        site: 'jobs',
        employerName: 'Fixture',
        customFetch,
        requestMinIntervalMs,
      })
    }

    const emptyPage = () => Response.json({ total: 0, jobPostings: [] })
    const rateLimited = (header?: string) =>
      new Response(null, { status: 429, headers: header === undefined ? {} : { 'Retry-After': header } })

    it.each([
      ['seconds', '2', 2000],
      ['HTTP-date', new Date('2030-01-01T00:00:02Z').toUTCString(), 2000],
      ['past HTTP-date', new Date('2029-12-31T23:59:59Z').toUTCString(), 0],
      ['missing', undefined, 1000],
      ['empty', '', 1000],
      ['malformed', 'unavailable', 1000],
      ['negative', '-1', 1000],
      ['non-HTTP date', '1/2/2030', 1000],
      ['non-decimal number', '0x10', 1000],
      ['zero', '0', 0],
      ['fractional', '0.125', 125],
    ])('honors the expected delay for %s', async (_label, header, delay) => {
      const fetchFn = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(rateLimited(header))
        .mockImplementation(async () => emptyPage())
      const connector = await makeConnector(fetchFn)
      const scan = connector.fetchListings()

      if (delay > 0) {
        await vi.advanceTimersByTimeAsync(delay - 1)
        expect(fetchFn).toHaveBeenCalledTimes(1)
        await vi.advanceTimersByTimeAsync(1)
      } else {
        await vi.advanceTimersByTimeAsync(0)
      }
      // Check dispatch before awaiting the scan, including if the retry was scheduled too late.
      expect(fetchFn).toHaveBeenCalledTimes(2)
      expect((await scan).errors).toEqual([])
    })

    it('waits across the timer limit without releasing a long cooldown early', async () => {
      const fetchFn = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(rateLimited('3000000'))
        .mockImplementation(async () => emptyPage())
      const connector = await makeConnector(fetchFn)
      const startedAt = Date.now()
      const scan = connector.fetchListings()
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersToNextTimerAsync()
      expect(Date.now() - startedAt).toBe(2147483647)
      expect(fetchFn).toHaveBeenCalledTimes(1)
      await vi.advanceTimersToNextTimerAsync()
      expect(Date.now() - startedAt).toBe(3000000000)
      expect(fetchFn).toHaveBeenCalledTimes(2)
      expect((await scan).errors).toEqual([])
    })

    it('keeps an unrepresentably large decimal cooldown cancellable', async () => {
      const fetchFn = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(rateLimited('9'.repeat(310)))
        .mockImplementation(async () => emptyPage())
      const connector = await makeConnector(fetchFn)
      const controller = new AbortController()
      const scan = connector.fetchListings(undefined, controller.signal)
      await vi.advanceTimersByTimeAsync(10000)
      expect(fetchFn).toHaveBeenCalledTimes(1)

      controller.abort(new Error('test deadline'))
      expect((await scan).errors.join(' ')).toContain('test deadline')
      expect(vi.getTimerCount()).toBe(0)
    })

    it('applies cooldown to a queued connector even after the fourth and final 429', async () => {
      let finishFourth!: (response: Response) => void
      const fetchFn = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(rateLimited('0'))
        .mockResolvedValueOnce(rateLimited('0'))
        .mockResolvedValueOnce(rateLimited('0'))
        .mockImplementationOnce(() => new Promise(resolve => { finishFourth = resolve }))
      const connector = await makeConnector(fetchFn)
      const otherFetch = vi.fn<typeof fetch>().mockImplementation(async () => emptyPage())
      const other = await makeConnector(otherFetch, 250)

      const firstScan = connector.fetchListings()
      await vi.advanceTimersByTimeAsync(0)
      expect(fetchFn).toHaveBeenCalledTimes(4)
      const otherScan = other.fetchListings()
      expect(otherFetch).not.toHaveBeenCalled()
      finishFourth(rateLimited('2'))
      expect((await firstScan).errors.join(' ')).toContain('HTTP 429')
      await vi.advanceTimersByTimeAsync(1999)
      expect(otherFetch).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(otherFetch).toHaveBeenCalledTimes(1)
      expect(fetchFn).toHaveBeenCalledTimes(4)
      expect((await otherScan).errors).toEqual([])
    })
  })

  it('honors an HTTP-date Retry-After value', async () => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0)
    let calls = 0
    const connector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      maxResults: 10,
      customFetch: (async (input: string | URL | Request) => {
        if (!String(input).endsWith('/jobs')) return new Response('{}', { status: 200 })
        calls++
        if (calls === 1) {
          return new Response('rate limited', {
            status: 429,
            headers: { 'Retry-After': new Date(Date.now() + 1_100).toUTCString() },
          })
        }
        return new Response(JSON.stringify({ total: 0, jobPostings: [] }), { status: 200 })
      }) as unknown as typeof fetch,
    })

    try {
      const result = await connector.fetchListings()
      expect(calls).toBe(2)
      expect(result.errors).toHaveLength(0)
      expect(result.retrievalIncomplete).not.toBe(true)
    } finally {
      randomSpy.mockRestore()
    }
  })

  it('shares Retry-After cooldown across concurrent Workday connector instances', async () => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0)
    let firstConnectorCalls = 0
    let thirdConnectorCalls = 0
    let firstRateLimitAt = 0
    let thirdConnectorStartedAt = 0
    let signalFirstStarted!: () => void
    let signalSecondStarted!: () => void
    const firstStarted = new Promise<void>(resolve => { signalFirstStarted = resolve })
    const secondStarted = new Promise<void>(resolve => { signalSecondStarted = resolve })
    let releaseSecond!: (response: Response) => void

    const firstConnector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'adobe',
      host: 'wd5',
      site: 'external',
      employerName: 'Adobe',
      customFetch: (async () => {
        firstConnectorCalls++
        signalFirstStarted()
        if (firstConnectorCalls === 1) {
          firstRateLimitAt = Date.now()
          return new Response('rate limited', {
            status: 429,
            headers: { 'Retry-After': '0.08' },
          })
        }
        return new Response(JSON.stringify({ total: 0, jobPostings: [] }), { status: 200 })
      }) as unknown as typeof fetch,
    })
    const secondConnector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'broadcom',
      host: 'wd1',
      site: 'external',
      employerName: 'Broadcom',
      customFetch: (() => {
        signalSecondStarted()
        return new Promise<Response>(resolve => { releaseSecond = resolve })
      }) as unknown as typeof fetch,
    })
    const thirdConnector = new WorkdayConnector({
      sourceInfo: dummySource,
      tenant: 'salesforce',
      host: 'wd12',
      site: 'external',
      employerName: 'Salesforce',
      customFetch: (async () => {
        thirdConnectorCalls++
        thirdConnectorStartedAt = Date.now()
        return new Response(JSON.stringify({ total: 0, jobPostings: [] }), { status: 200 })
      }) as unknown as typeof fetch,
    })

    try {
      const firstPromise = firstConnector.checkHealth()
      const secondPromise = secondConnector.checkHealth()
      const thirdPromise = thirdConnector.checkHealth()
      await Promise.all([firstStarted, secondStarted])
      await Promise.resolve()
      await Promise.resolve()

      expect(firstConnectorCalls).toBe(1)
      expect(thirdConnectorCalls).toBe(0)

      releaseSecond(new Response(JSON.stringify({ total: 0, jobPostings: [] }), { status: 200 }))
      const [firstHealth, secondHealth, thirdHealth] = await Promise.all([
        firstPromise,
        secondPromise,
        thirdPromise,
      ])

      expect(firstHealth.healthy).toBe(true)
      expect(secondHealth.healthy).toBe(true)
      expect(thirdHealth.healthy).toBe(true)
      expect(firstConnectorCalls).toBe(2)
      expect(thirdConnectorCalls).toBe(1)
      expect(thirdConnectorStartedAt - firstRateLimitAt).toBeGreaterThanOrEqual(75)
    } finally {
      releaseSecond?.(new Response(JSON.stringify({ total: 0, jobPostings: [] }), { status: 200 }))
      randomSpy.mockRestore()
    }
  })

})
