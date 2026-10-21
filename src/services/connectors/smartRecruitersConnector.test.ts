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

    const scanResult = await connector.fetchListings()
    expect(scanResult.itemsProcessed).toBe(1)
    expect(scanResult.validListings.length).toBe(1)

    const job = scanResult.validListings[0]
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
})
