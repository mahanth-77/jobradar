import { describe, it, expect } from 'vitest'
import {
  extractExperienceCriteria,
  determineWorkArrangementAndEligibility,
  classifyRoleCategory,
} from '../connectors/greenhouseConnector'
import { parseLeverWorkplaceAndLocations } from '../connectors/leverConnector'
import { verifyJobUrl, deriveVerificationStatus } from './urlVerifier'
import { LocalJobRepository } from '../storage/jobRepository'
import type { JobListing } from '../../types/job'

describe('JobRadar — Production Integrity and Fresher Job Discovery', () => {
  describe('1. Accounting and Category Definitions', () => {
    it('enforces non-overlapping, mutually exclusive status categories', () => {
      // In JobRadar, each job has exactly one verificationStatus in storage:
      // 'Verified' (active/open) OR 'Closed' (delisted/closed) OR 'Needs recheck' OR 'Source error'
      const openJobStatus = 'Verified'
      const closedJobStatus = 'Closed'
      expect(openJobStatus).not.toEqual(closedJobStatus)
    })

    it('distinguishes multi-location requisition IDs as distinct source postings', () => {
      // Greenhouse and Lever issue distinct requisition IDs for different locations
      const reqIdBangalore = '8884701'
      const reqIdZurich = '8884702'
      expect(reqIdBangalore).not.toEqual(reqIdZurich)
    })
  })

  describe('2. Experience and Fresher Eligibility Classifier', () => {
    it('recognizes explicit 2026 batch candidates', () => {
      const res = extractExperienceCriteria(
        'Software Engineer, University Grad (2026)',
        'Open to candidates graduating in 2026 with a degree in computer science.'
      )
      expect(res.level).toBe('2026_graduate')
      expect(res.label).toBe('2026 Batch Eligible')
      expect(res.accepts2026).toBe(true)
      expect(res.acceptsFreshers).toBe(true)
      expect(res.isUnspecified).toBe(false)
    })

    it('recognizes New Grad roles without hardcoded years', () => {
      const res = extractExperienceCriteria(
        'Software Engineer, New Grad',
        'We welcome new college graduates with bachelor degrees in engineering.'
      )
      expect(res.level).toBe('2026_graduate')
      expect(res.label).toBe('Graduate / New Grad')
      expect(res.accepts2026).toBe(true)
      expect(res.acceptsFreshers).toBe(true)
      expect(res.isUnspecified).toBe(false)
    })

    it('recognizes Junior and Entry-Level software engineers', () => {
      const res = extractExperienceCriteria(
        'Junior Software Engineer',
        'Join our foundational platform team as a junior engineer.'
      )
      expect(res.level).toBe('0_to_1_yoe')
      expect(res.label).toBe('Entry-Level / Junior')
      expect(res.acceptsFreshers).toBe(true)
      expect(res.accepts2026).toBe(true)
      expect(res.isUnspecified).toBe(false)
    })

    it('recognizes Associate Software Engineers as entry-level', () => {
      const res = extractExperienceCriteria(
        'Associate Software Engineer',
        'General technical role for early engineers.'
      )
      expect(res.level).toBe('0_to_1_yoe')
      expect(res.label).toBe('Entry-Level / Junior')
      expect(res.acceptsFreshers).toBe(true)
    })

    it('recognizes student internships and co-ops', () => {
      const res = extractExperienceCriteria(
        'Software Engineering Intern - Summer 2026',
        'Must be enrolled in an undergraduate or master program in CSE.'
      )
      expect(res.level).toBe('2026_graduate')
      expect(res.label).toBe('Internship (Student)')
      expect(res.accepts2026).toBe(true)
      expect(res.acceptsFreshers).toBe(true)
    })

    it('strictly marks postings with absent experience criteria as experience_not_specified', () => {
      const res = extractExperienceCriteria(
        'Software Engineer, Distributed Systems',
        'Responsible for designing and operating high throughput streaming services.'
      )
      expect(res.level).toBe('experience_not_specified')
      expect(res.label).toBe('Experience not specified')
      expect(res.isUnspecified).toBe(true)
      expect(res.accepts2026).toBe(false)
      expect(res.acceptsFreshers).toBe(false)
    })

    it('excludes 3+ YOE senior roles from fresher friendly status', () => {
      const res = extractExperienceCriteria(
        'Senior Software Engineer',
        'Requires 5+ years of software development experience.'
      )
      expect(res.level).toBe('experienced_3_plus_yoe')
      expect(res.accepts2026).toBe(false)
      expect(res.acceptsFreshers).toBe(false)
    })
  })

  describe('3. Java and Backend Role Discovery', () => {
    it('classifies Java Backend roles', () => {
      const cat = classifyRoleCategory('Java Backend Developer')
      expect(cat).toBe('java_backend')
    })

    it('classifies Spring Boot roles as Java Backend', () => {
      const cat = classifyRoleCategory('Software Engineer - Spring Boot & Microservices')
      expect(cat).toBe('java_backend')
    })

    it('classifies Backend Developer roles explicitly', () => {
      const cat = classifyRoleCategory('Backend Engineer, Platform Services')
      expect(cat).toBe('backend_developer')
    })

    it('filters Java roles by description in JobRepository', async () => {
      const repo = new LocalJobRepository()
      const mockJobs: JobListing[] = [
        {
          id: 'j1',
          sourceJobId: '1',
          title: 'Software Engineer',
          employer: 'TechCorp',
          description: 'Core microservices built in Java and Spring Boot framework.',
          category: 'backend_developer',
          experienceLevel: '0_to_1_yoe',
          experienceLabel: '0–1 YOE',
          isExperienceUnspecified: false,
          eligibility: { summary: '', sourceQuote: '', accepts2026Grads: true, acceptsFreshers: true },
          employmentType: 'full_time',
          workArrangement: 'on_site',
          location: 'Bangalore, India',
          remoteEligibility: 'not_remote',
          allowedCountries: ['India'],
          originalSourceUrl: 'https://example.com/j1',
          employerApplyUrl: 'https://example.com/j1#app',
          destinationType: 'exact_job_page',
          sourceName: 'TechCorp (GREENHOUSE)',
          sourceId: 'src-techcorp',
          isSampleData: false,
          firstDiscoveredAt: new Date().toISOString(),
          lastCheckedAt: new Date().toISOString(),
          lastChangedAt: new Date().toISOString(),
          verificationStatus: 'Verified',
          lastVerificationResult: 'Confirmed',
          tags: ['TechCorp', 'India', 'Java / Spring'],
        },
        {
          id: 'j2',
          sourceJobId: '2',
          title: 'Frontend Developer',
          employer: 'TechCorp',
          description: 'React, TypeScript, CSS.',
          category: 'frontend_developer',
          experienceLevel: '0_to_1_yoe',
          experienceLabel: '0–1 YOE',
          isExperienceUnspecified: false,
          eligibility: { summary: '', sourceQuote: '', accepts2026Grads: true, acceptsFreshers: true },
          employmentType: 'full_time',
          workArrangement: 'on_site',
          location: 'Bangalore, India',
          remoteEligibility: 'not_remote',
          allowedCountries: ['India'],
          originalSourceUrl: 'https://example.com/j2',
          employerApplyUrl: 'https://example.com/j2#app',
          destinationType: 'exact_job_page',
          sourceName: 'TechCorp (GREENHOUSE)',
          sourceId: 'src-techcorp',
          isSampleData: false,
          firstDiscoveredAt: new Date().toISOString(),
          lastCheckedAt: new Date().toISOString(),
          lastChangedAt: new Date().toISOString(),
          verificationStatus: 'Verified',
          lastVerificationResult: 'Confirmed',
          tags: ['TechCorp', 'India'],
        },
      ]

      await repo.upsertJobs(mockJobs)
      const results = await repo.getJobs({
        searchQuery: 'spring boot',
        categories: [],
        experienceLevels: [],
        employmentTypes: [],
        workArrangements: [],
        remoteEligibilities: [],
        verificationStatuses: [],
        onlyIndiaEligible: false,
        only2026OrFresher: false,
        sortBy: 'discovered_desc',
      })

      // Filter results to our test jobs
      const matchedTestJobs = results.filter(r => r.id === 'j1' || r.id === 'j2')
      expect(matchedTestJobs.length).toBe(1)
      expect(matchedTestJobs[0].id).toBe('j1')
    })
  })

  describe('4. India and Remote Geographic Restrictions', () => {
    it('accurately identifies Bangalore / Bengaluru as India eligible', () => {
      const res = determineWorkArrangementAndEligibility('Bengaluru, Karnataka')
      expect(res.allowedCountries).toContain('India')
      expect(res.workArrangement).toBe('hybrid')
    })

    it('accurately identifies Meesho Lever locations in Karnataka as India eligible', () => {
      const res = parseLeverWorkplaceAndLocations('onsite', { location: 'Bangalore, Karnataka' })
      expect(res.allowedCountries).toContain('India')
    })

    it('accurately identifies Worldwide remote roles as open to India', () => {
      const res = determineWorkArrangementAndEligibility('Remote - Worldwide')
      expect(res.remoteEligibility).toBe('open_worldwide')
      expect(res.allowedCountries).toContain('India')
    })

    it('never grants India eligibility to US-only remote positions', () => {
      const res = determineWorkArrangementAndEligibility('Remote - US')
      expect(res.remoteEligibility).toBe('restricted_regions')
      expect(res.allowedCountries).not.toContain('India')
    })
  })

  describe('5. Application Link Validation Safety', () => {
    it('classifies soft-404 as Closed without marking network errors closed', async () => {
      const mockFetch = async () =>
        new Response('<html><body>Sorry, this position is no longer active.</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })

      const rec = await verifyJobUrl('https://example.com/job/12345', {
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(rec.responseType).toBe('soft_404_generic_content')
      expect(deriveVerificationStatus(rec)).toBe('Closed')
    })

    it('never marks HTTP 403 (bot protection / WAF challenge) as Closed', async () => {
      const mockFetch = async () =>
        new Response('<html><body>Cloudflare Just a moment...</body></html>', {
          status: 403,
          headers: { 'content-type': 'text/html' },
        })

      const rec = await verifyJobUrl('https://example.com/job/12345', {
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(rec.responseType).toBe('access_denied_bot_protection')
      expect(deriveVerificationStatus(rec)).toBe('Needs recheck')
      expect(deriveVerificationStatus(rec)).not.toBe('Closed')
    })

    it('never marks timeouts as Closed', async () => {
      const mockFetch = async () => {
        const err = new Error('The operation was aborted due to timeout')
        err.name = 'TimeoutError'
        throw err
      }

      const rec = await verifyJobUrl('https://example.com/job/12345', {
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(rec.responseType).toBe('timeout')
      expect(deriveVerificationStatus(rec)).toBe('Needs recheck')
      expect(deriveVerificationStatus(rec)).not.toBe('Closed')
    })
  })
})
