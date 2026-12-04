import { describe, it, expect, vi } from 'vitest'
import {
  SmartRecruitersJobBoardConnector,
  parseSmartRecruitersLocation,
  classifySmartRecruitersCategory,
} from './smartRecruitersConnector'
import type { JobSource } from '../../types/source'

describe('SmartRecruitersJobBoardConnector', () => {
  const dummySource: JobSource = {
    id: 'src-sr-freshworks',
    name: 'Freshworks (SMARTRECRUITERS)',
    type: 'official_api',
    baseUrl: 'https://api.smartrecruiters.com/v1/companies/freshworks',
    status: 'healthy',
    lastSyncAt: null,
    syncCadenceHours: 12,
    activeListingsCount: 0,
    totalDiscoveredCount: 0,
    failureCountConsecutive: 0,
    isPermitted: true,
    requiresAuth: false,
    notes: 'Freshworks official SmartRecruiters board',
  }

  it('normalizes locations and remote eligibility correctly', () => {
    // 1. India on-site
    const res1 = parseSmartRecruitersLocation({
      city: 'Bengaluru',
      region: 'Karnataka',
      country: 'in',
      remote: false,
    })
    expect(res1.workArrangement).toBe('on_site')
    expect(res1.remoteEligibility).toBe('not_remote')
    expect(res1.allowedCountries).toContain('India')
    expect(res1.locationString).toContain('Bengaluru')

    // 2. India remote
    const res2 = parseSmartRecruitersLocation({
      city: 'Delhi',
      country: 'in',
      remote: true,
    })
    expect(res2.workArrangement).toBe('remote')
    expect(res2.remoteEligibility).toBe('india_only')
    expect(res2.allowedCountries).toContain('India')

    // 3. Worldwide remote
    const res3 = parseSmartRecruitersLocation({
      city: 'Worldwide',
      country: 'Remote',
      remote: true,
    })
    expect(res3.workArrangement).toBe('remote')
    expect(res3.remoteEligibility).toBe('open_worldwide')
    expect(res3.allowedCountries).toContain('India')
  })

  it('classifies roles accurately', () => {
    expect(classifySmartRecruitersCategory('Software Engineer Internship', 'Engineering', 'Internship')).toBe('internship_graduate_program')
    expect(classifySmartRecruitersCategory('Java Backend Engineer', 'Product')).toBe('java_backend')
    expect(classifySmartRecruitersCategory('SDET / QA Automation Engineer')).toBe('sdet_qa_automation')
    expect(classifySmartRecruitersCategory('DevOps / Site Reliability Engineer')).toBe('devops_platform')
    expect(classifySmartRecruitersCategory('Frontend Developer - React')).toBe('frontend_developer')
  })

  it('fetches and maps SmartRecruiters postings to JobRadar listings accurately', async () => {
    const mockList = {
      totalFound: 1,
      offset: 0,
      limit: 100,
      content: [
        {
          id: 'sr-12345',
          name: 'Junior Software Engineer - Backend',
          releasedDate: '2026-03-01T10:00:00Z',
          location: {
            city: 'Bengaluru',
            region: 'Karnataka',
            country: 'in',
            remote: false,
          },
          department: { id: 'eng', label: 'Engineering' },
          experienceLevel: { id: 'entry', label: 'Entry Level' },
          typeOfEmployment: { id: 'ft', label: 'Full-time' },
        },
      ],
    }

    const mockDetail = {
      id: 'sr-12345',
      name: 'Junior Software Engineer - Backend',
      active: true,
      jobAd: {
        sections: {
          jobDescription: {
            title: 'Job Description',
            text: '<p>Join our core backend engineering team building high scale distributed systems.</p>',
          },
          qualifications: {
            title: 'Qualifications',
            text: '<p>Bachelor degree in Computer Science. 0-1 years of experience in Java or Python.</p>',
          },
        },
      },
    }

    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/postings?')) {
        return Promise.resolve({
          ok: true,
          json: async () => mockList,
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => mockDetail,
      })
    })

    const connector = new SmartRecruitersJobBoardConnector(
      dummySource,
      'freshworks',
      'Freshworks',
      mockFetch as any
    )

    const started = Date.now()
    const scanResult = await connector.fetchListings()
    expect(scanResult.itemsProcessed).toBe(1)
    expect(scanResult.validListings.length).toBe(1)

    const job = scanResult.validListings[0]
    expect(Date.parse(job.firstDiscoveredAt!)).toBeGreaterThanOrEqual(started)
    expect(Date.parse(job.firstDiscoveredAt!)).toBeLessThanOrEqual(Date.now())
    expect(scanResult.freshListingSourceId).toBe(job.sourceId)
    expect(job.lastVerifiedAt).toBeUndefined()
    expect(job.originalPostingDate).toBe('2026-03-01T10:00:00Z')
    expect(job.title).toBe('Junior Software Engineer - Backend')
    expect(job.employer).toBe('Freshworks')
    expect(job.allowedCountries).toContain('India')
    expect(job.fresherCategory).toBe('confirmed_fresher_new_grad')
    expect(job.originalSourceUrl).toContain('freshworks/sr-12345')
  })

  it('verifies active and inactive status correctly', async () => {
    const mockActiveFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: '123', active: true, name: 'SWE' }),
    })

    const connector = new SmartRecruitersJobBoardConnector(
      dummySource,
      'freshworks',
      'Freshworks',
      mockActiveFetch as any
    )

    const res1 = await connector.verifyListing('123', 'https://jobs.smartrecruiters.com/freshworks/123')
    expect(res1.isOpen).toBe(true)

    const mock404Fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    })

    const connectorClosed = new SmartRecruitersJobBoardConnector(
      dummySource,
      'freshworks',
      'Freshworks',
      mock404Fetch as any
    )
    const res2 = await connectorClosed.verifyListing('123', 'https://jobs.smartrecruiters.com/freshworks/123')
    expect(res2.isOpen).toBe(false)
  })

  it('queries regional India endpoint when hiringInIndia is true and deduplicates postings', async () => {
    const urlsRequested: string[] = []
    const mockRegionalFetch = vi.fn().mockImplementation((url: string) => {
      urlsRequested.push(url)
      if (url.includes('postings/')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 'sr-duplicate', name: 'Software Engineer', active: true })
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          totalFound: 1,
          offset: 0,
          limit: 100,
          content: [
            {
              id: 'sr-duplicate',
              name: 'Software Engineer',
              department: { label: 'Engineering' },
              location: { city: 'Bengaluru', country: 'in' },
            }
          ]
        })
      })
    })

    const indiaSource: JobSource = {
      ...dummySource,
      id: 'src-sr-bosch',
      name: 'Bosch (SMARTRECRUITERS)',
      notes: 'Bosch in India',
    }
    // Set hiringInIndia flag
    ;(indiaSource as any).hiringInIndia = true

    const connector = new SmartRecruitersJobBoardConnector(
      indiaSource,
      'boschgroup',
      'Bosch',
      mockRegionalFetch as any
    )

    const scanResult = await connector.fetchListings()
    expect(urlsRequested.some(u => u.includes('country=in'))).toBe(true)
    // Deduplication ensures item is processed once despite being in both feeds
    expect(scanResult.validListings.length).toBe(1)
  })

  it('instantiates and validates newly automated representative employers Nielsen and Sopra Steria', async () => {
    const mockFetch = vi.fn().mockImplementation(() => {
      return Promise.resolve({
        ok: true,
        json: async () => ({
          totalFound: 1,
          content: [
            {
              id: 'role-123',
              name: 'Graduate Software Developer',
              releasedDate: '2026-10-18T10:00:00Z',
              location: { city: 'Noida', country: 'in' },
              department: { label: 'Software Engineering' },
            },
          ],
        }),
      })
    })

    const nielsenDef = {
      ...dummySource,
      id: 'src-sr-nielsen',
      name: 'Nielsen (SMARTRECRUITERS)',
    }
    const nielsenConnector = new SmartRecruitersJobBoardConnector(
      nielsenDef,
      'TheNielsenCompany',
      'Nielsen',
      mockFetch as any
    )
    const nielsenResult = await nielsenConnector.fetchListings()
    expect(nielsenResult.errors).toHaveLength(0)
    expect(nielsenResult.validListings.length).toBe(1)
    expect(nielsenResult.validListings[0].employer).toBe('Nielsen')
    expect(nielsenResult.validListings[0].location).toContain('Noida')

    const sopraDef = {
      ...dummySource,
      id: 'src-sr-sopra-steria',
      name: 'Sopra Steria (SMARTRECRUITERS)',
    }
    const sopraConnector = new SmartRecruitersJobBoardConnector(
      sopraDef,
      'SopraSteria1',
      'Sopra Steria',
      mockFetch as any
    )
    const sopraResult = await sopraConnector.fetchListings()
    expect(sopraResult.errors).toHaveLength(0)
    expect(sopraResult.validListings.length).toBe(1)
    expect(sopraResult.validListings[0].employer).toBe('Sopra Steria')
  })

  const srItem = (id: string, name: string) => ({
    id,
    name,
    location: { city: 'Bengaluru', country: 'in' },
    department: { label: 'Engineering' },
  })

  it('stops pagination and preserves the first page when the next page is cancelled', async () => {
    const controller = new AbortController()
    const offsets: string[] = []
    let activeSignal: AbortSignal | null | undefined
    const fetchFn: typeof fetch = async (input, init) => {
      const offset = new URL(String(input)).searchParams.get('offset')
      if (offset === null) throw new Error('Unexpected detail request')
      offsets.push(offset)
      if (offset === '0') {
        return Response.json({
          totalFound: 300,
          content: Array.from({ length: 100 }, (_, i) => srItem(`abort-page-${i}`, 'Senior Software Engineer')),
        })
      }

      activeSignal = init?.signal
      controller.abort(new Error('page deadline'))
      activeSignal?.throwIfAborted()
      return Response.json({
        totalFound: 300,
        content: Array.from({ length: 100 }, (_, i) => srItem(`late-page-${i}`, 'Senior Software Engineer')),
      })
    }
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn)
    const result = await connector.fetchListings(undefined, controller.signal)

    expect(activeSignal?.aborted).toBe(true)
    expect(offsets).toEqual(['0', '100'])
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.errors.join(' ')).toContain('page deadline')
    expect(result.itemsProcessed).toBe(100)
    expect(result.validListings).toHaveLength(100)
  })

  it.each([1, 10])('settles active detail requests and skips queued work after cancelling a board with %i postings', async count => {
    const controller = new AbortController()
    const detailSignals: AbortSignal[] = []
    let settled = 0
    const fetchFn: typeof fetch = async (input, init) => {
      if (new URL(String(input)).searchParams.has('offset')) {
        return Response.json({
          totalFound: count,
          content: Array.from({ length: count }, (_, i) => srItem(`abort-detail-${count}-${i}`, 'Software Engineer')),
        })
      }

      const detailSignal = init?.signal
      if (!detailSignal) throw new Error('Missing request signal')
      detailSignals.push(detailSignal)
      if (detailSignals.length === Math.min(count, 8)) {
        queueMicrotask(() => controller.abort(new Error('detail deadline')))
      }
      try {
        if (controller.signal.aborted) return Response.json({})
        return await new Promise<Response>((resolve, reject) => {
          controller.signal.addEventListener('abort', () => {
            if (detailSignal.aborted) reject(detailSignal.reason)
            else resolve(Response.json({}))
          }, { once: true })
        })
      } finally {
        settled++
      }
    }
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn)
    const result = await connector.fetchListings(undefined, controller.signal)

    expect(detailSignals).toHaveLength(Math.min(count, 8))
    expect(detailSignals.every(detailSignal => detailSignal.aborted)).toBe(true)
    expect(settled).toBe(detailSignals.length)
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.errors.join(' ')).toContain('detail deadline')
    expect(result.validListings).toHaveLength(count)
  })

  it('uses listing metadata after an ordinary detail failure without making the scan incomplete', async () => {
    const fetchFn = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({
        totalFound: 1, content: [srItem('detail-failure-fallback', 'Software Engineer')],
      }))
      .mockRejectedValueOnce(new Error('detail transport failed'))
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn)
    const result = await connector.fetchListings(undefined, new AbortController().signal)

    expect(fetchFn).toHaveBeenCalledTimes(2)
    expect(result.retrievalIncomplete).toBe(false)
    expect(result.errors).toEqual([])
    expect(result.freshListingSourceId).toBeUndefined()
    expect(result.validListings[0]?.sourceJobId).toBe('detail-failure-fallback')
  })

  it('does not mark a below-cap SmartRecruiters scan incomplete', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 1, content: [srItem('sr-1', 'Software Engineer')] }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 1)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  const fullPage = (prefix: string) =>
    Array.from({ length: 100 }, (_, i) => srItem(`${prefix}-${i}`, 'Software Engineer'))

  it('treats a SmartRecruiters scan exactly at the cap as complete when totalFound matches the retrieved count', async () => {
    const page = fullPage('exact')
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 100, content: page }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 1)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(100)
    expect(result.validListings.length).toBeGreaterThan(0)
  })

  it('marks a full-cap SmartRecruiters scan incomplete when totalFound is missing', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: fullPage('missing') }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 1)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(100)
    expect(result.validListings.length).toBeGreaterThan(0)
  })

  it('marks a full-cap SmartRecruiters scan incomplete when totalFound is invalid', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 'unknown', content: fullPage('invalid') }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 1)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(100)
    expect(result.validListings.length).toBeGreaterThan(0)
  })

  it('marks a SmartRecruiters scan incomplete when totalFound exceeds the safety cap', async () => {
    const page = fullPage('beyond')
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 250, content: page }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 1)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.errors.some(error => error.includes('exceeds unique retrieved'))).toBe(true)
    expect(result.itemsProcessed).toBe(100)
    expect(result.validListings.length).toBeGreaterThan(0)
  })

  it('marks a short SmartRecruiters page incomplete when totalFound exceeds the retrieved count', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 250, content: Array.from({ length: 50 }, (_, i) => srItem(`short-${i}`, 'Software Engineer')) }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(50)
    expect(result.validListings.length).toBeGreaterThan(0)
  })

  it('marks an empty SmartRecruiters page incomplete when totalFound exceeds the retrieved count', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ totalFound: 250, content: [srItem('kept', 'Software Engineer')] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ totalFound: 250, content: [] }),
      })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(1)
    expect(result.validListings.length).toBe(1)
  })

  it('treats a short SmartRecruiters page as complete when totalFound equals the retrieved count', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 2, content: [srItem('a', 'Software Engineer'), srItem('b', 'Backend Engineer')] }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(2)
  })

  it('preserves a confirmed empty SmartRecruiters board as complete', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 0, content: [] }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 1)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(0)
  })

  it.each([
    { firstTotal: 0, nextTotal: 0, hasNextPosting: false, expectedCount: 100, incomplete: true },
    { firstTotal: 0, nextTotal: 101, hasNextPosting: true, expectedCount: 101, incomplete: false },
    { firstTotal: 0, nextTotal: 100, hasNextPosting: true, expectedCount: 101, incomplete: true },
    { firstTotal: 101, nextTotal: 0, hasNextPosting: true, expectedCount: 101, incomplete: true },
  ])('checks completeness after SmartRecruiters totals of $firstTotal then $nextTotal', async ({
    firstTotal, nextTotal, hasNextPosting, expectedCount, incomplete,
  }) => {
    const offsets: string[] = []
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const offset = new URL(String(input)).searchParams.get('offset')
      if (offset === null) return new Response(null, { status: 404 })
      offsets.push(offset)
      return Response.json(offset === '0'
        ? { totalFound: firstTotal, content: fullPage('zero-total') }
        : { totalFound: nextTotal, content: hasNextPosting ? [srItem('next', 'Software Engineer')] : [] })
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn, 2)
    const result = await connector.fetchListings()

    expect(offsets).toEqual(['0', '100'])
    expect(result.itemsProcessed).toBe(expectedCount)
    expect(Boolean(result.retrievalIncomplete)).toBe(incomplete)
    expect(result.errors).toHaveLength(incomplete ? 1 : 0)
  })

  it('marks a short SmartRecruiters page incomplete when totalFound is missing', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: [srItem('short-missing', 'Software Engineer')] }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.validListings.length).toBe(1)
  })

  it('marks an empty SmartRecruiters page incomplete when totalFound is missing', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ content: [] }) })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
  })

  it('does not let a smaller later SmartRecruiters total erase an earlier larger total', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ totalFound: 10, content: [srItem('a', 'Software Engineer')] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ totalFound: 1, content: [] }) })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
    expect(result.itemsProcessed).toBe(1)
  })

  it('uses a larger later SmartRecruiters total when judging completeness', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ totalFound: 1, content: [srItem('a', 'Software Engineer'), srItem('b', 'Backend Engineer')] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ totalFound: 2, content: [] }) })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.itemsProcessed).toBe(2)
  })

  it('marks a SmartRecruiters scan incomplete when a valid total is followed by an invalid total', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ totalFound: 3, content: [srItem('a', 'Software Engineer')] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ totalFound: 'bad', content: [] }) })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 2)
    const result = await connector.fetchListings()
    expect(result.retrievalIncomplete).toBe(true)
  })

  it('counts unique SmartRecruiters IDs across duplicate pages', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ totalFound: 2, content: [srItem('dup', 'Software Engineer'), srItem('dup', 'Software Engineer')] }),
    })
    const connector = new SmartRecruitersJobBoardConnector(dummySource, 'freshworks', 'Freshworks', fetchFn as any, 1)
    const result = await connector.fetchListings()
    expect(result.itemsProcessed).toBe(1)
    expect(result.retrievalIncomplete).toBe(true)
  })

  it.each([800, 5196])('retrieves all %i SmartRecruiters postings within the default page budget', async (total) => {
    const fetchFn = vi.fn().mockImplementation((input: string | URL | Request) => {
      const url = String(input)
      if (url.includes('/postings?')) {
        const parsed = new URL(url)
        const offset = Number(parsed.searchParams.get('offset') || 0)
        const content = Array.from(
          { length: Math.min(100, total - offset) },
          (_, index) => srItem(`large-${offset + index}`, 'Software Engineer')
        )
        return Promise.resolve({
          ok: true,
          json: async () => ({ totalFound: total, offset, limit: 100, content }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ id: 'detail', name: 'Software Engineer', active: true }),
      })
    })

    const connector = new SmartRecruitersJobBoardConnector(
      dummySource,
      'freshworks',
      'Freshworks',
      fetchFn as any
    )
    const result = await connector.fetchListings()

    expect(fetchFn.mock.calls.filter(([input]) => String(input).includes('/postings?'))).toHaveLength(Math.ceil(total / 100))
    expect(result.retrievalIncomplete).not.toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.itemsProcessed).toBe(total)
  })

})
