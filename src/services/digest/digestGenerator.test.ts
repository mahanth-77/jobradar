import { describe, it, expect } from 'vitest'
import { generateDailyDigest, formatDigestAsMarkdown, formatDigestForGitHubStepSummary } from './digestGenerator'
import type { JobListing } from '../../types/job'
import type { DiscoverySyncReport } from '../connectors/discoveryEngine'

describe('digestGenerator', () => {
  const baseJob: JobListing = {
    id: 'test-canonical-101',
    sourceId: 'src-greenhouse-canonical',
    sourceName: 'Canonical',
    sourceJobId: '101',
    title: 'Graduate Software Engineer',
    employer: 'Canonical',
    description: 'We are hiring 2026 graduates for our distributed software engineering program.',
    category: 'backend_developer',
    experienceLevel: '2026_graduate',
    experienceLabel: 'Fresher / 2026 Graduate',
    isExperienceUnspecified: false,
    eligibility: {
      summary: '2026 graduate opening',
      accepts2026Grads: true,
      acceptsFreshers: true,
      sourceQuote: '2026 graduates welcome',
    },
    employmentType: 'full_time',
    workArrangement: 'remote',
    remoteEligibility: 'open_worldwide',
    allowedCountries: ['Worldwide', 'India'],
    location: 'Remote Worldwide',
    employerApplyUrl: 'https://boards.greenhouse.io/canonical/jobs/101',
    originalSourceUrl: 'https://boards.greenhouse.io/canonical/jobs/101',
    destinationType: 'exact_job_page',
    isSampleData: false,
    firstDiscoveredAt: '2026-10-18T10:00:00Z',
    lastCheckedAt: '2026-10-18T10:00:00Z',
    lastChangedAt: '2026-10-18T10:00:00Z',
    verificationStatus: 'Verified',
    lastVerificationResult: 'Confirmed active',
    tags: ['Graduate', 'Remote'],
  }

  const mockSyncReport: DiscoverySyncReport = {
    timestamp: '2026-10-18T12:00:00Z',
    totalSourcesChecked: 2,
    totalItemsFetched: 50,
    validJobsIngested: 45,
    newJobsAdded: 1,
    existingJobsUpdated: 0,
    jobsMarkedClosed: 1,
    errors: [],
    outcome: 'success',
    scans: [
      {
        id: 'scan-1',
        sourceId: 'src-greenhouse-canonical',
        sourceName: 'Canonical Greenhouse API',
        startedAt: '2026-10-18T11:59:00Z',
        completedAt: '2026-10-18T12:00:00Z',
        durationMs: 1000,
        outcome: 'success',
        totalFetched: 30,
        newJobsDiscovered: 1,
        existingJobsUpdated: 0,
        jobsMarkedClosed: 0,
        unverifiedCount: 0,
        isManualTrigger: false,
      },
    ],
  }

  it('correctly categorizes newly discovered jobs without false duplicates', () => {
    const previousCatalog: JobListing[] = []
    const currentCatalog: JobListing[] = [baseJob]

    const digest = generateDailyDigest(currentCatalog, previousCatalog, mockSyncReport, 'test-digest-01')

    expect(digest.summaryCounts.newlyDiscoveredCount).toBe(1)
    expect(digest.newlyDiscoveredJobs[0].id).toBe('test-canonical-101')
    expect(digest.newlyDiscoveredJobs[0].title).toBe('Graduate Software Engineer')
  })

  it('never marks an existing job as newly discovered on repeat scan', () => {
    const previousCatalog: JobListing[] = [{ ...baseJob }]
    const currentCatalog: JobListing[] = [{ ...baseJob }]

    const digest = generateDailyDigest(currentCatalog, previousCatalog, mockSyncReport, 'test-digest-02')

    expect(digest.summaryCounts.newlyDiscoveredCount).toBe(0)
    expect(digest.newlyDiscoveredJobs.length).toBe(0)
  })

  it('detects material changes (title, location, eligibility) accurately', () => {
    const previousCatalog: JobListing[] = [{ ...baseJob, title: 'Junior Software Engineer' }]
    const currentCatalog: JobListing[] = [{ ...baseJob, title: 'Associate Software Engineer' }]

    const digest = generateDailyDigest(currentCatalog, previousCatalog, mockSyncReport, 'test-digest-03')

    expect(digest.summaryCounts.materiallyChangedCount).toBe(1)
    expect(digest.materiallyChangedJobs[0].changeSummary).toContain('Title changed')
  })

  it('clearly separates 2026 graduates and unspecified experience roles', () => {
    const unspecifiedJob: JobListing = {
      ...baseJob,
      id: 'job-unspecified-1',
      sourceJobId: 'unspec-1',
      title: 'DevOps Specialist',
      experienceLevel: 'experience_not_specified',
      experienceLabel: 'Experience not specified',
      isExperienceUnspecified: true,
      eligibility: {
        summary: 'Not specified',
        sourceQuote: 'Experience criteria omitted',
        accepts2026Grads: false,
        acceptsFreshers: false,
      },
    }

    const currentCatalog: JobListing[] = [baseJob, unspecifiedJob]
    const digest = generateDailyDigest(currentCatalog, [], mockSyncReport, 'test-digest-04')

    expect(digest.eligible2026Freshers.length).toBe(1)
    expect(digest.eligible2026Freshers[0].id).toBe('test-canonical-101')

    expect(digest.unspecifiedExperienceRoles.length).toBe(1)
    expect(digest.unspecifiedExperienceRoles[0].id).toBe('job-unspecified-1')
  })

  it('identifies confirmed closed jobs with closure evidence', () => {
    const closedJob: JobListing = {
      ...baseJob,
      id: 'closed-01',
      verificationStatus: 'Closed',
      closureEvidence: 'Requisition HTTP 404: job no longer listed on board.',
    }

    const digest = generateDailyDigest([closedJob], [baseJob], mockSyncReport, 'test-digest-05')

    expect(digest.summaryCounts.confirmedClosedCount).toBe(1)
    expect(digest.confirmedClosedJobs[0].closureEvidence).toContain('HTTP 404')
  })

  it('generates formatted markdown with executive summary and categorized tables', () => {
    const digest = generateDailyDigest([baseJob], [], mockSyncReport, 'test-digest-06')
    const md = formatDigestAsMarkdown(digest)

    expect(md).toContain('# JobRadar Daily Opportunity Digest')
    expect(md).toContain('## Executive Summary')
    expect(md).toContain('Graduate Software Engineer')
    expect(md).toContain('https://boards.greenhouse.io/canonical/jobs/101')
  })

  it('strictly excludes closed jobs from active fresher and India recommendations', () => {
    const closedFresher: JobListing = {
      ...baseJob,
      id: 'src-gh-cloudsek-6222340004',
      title: 'SDE Intern - Backend',
      employer: 'CloudSEK',
      verificationStatus: 'Closed',
      experienceLevel: '2026_graduate',
      fresherCategory: 'eligible_internship',
      closureEvidence: 'Official Greenhouse API returned 404 Job not found. Requisition delisted.',
    }

    const activeFresher: JobListing = {
      ...baseJob,
      id: 'src-greenhouse-canonical-8249005',
      title: 'Graduate Software Engineer',
      verificationStatus: 'Verified',
    }

    const digest = generateDailyDigest([closedFresher, activeFresher], [closedFresher, activeFresher], mockSyncReport, 'test-digest-07')

    // Confirm closed job is NOT in active fresher recommendations
    expect(digest.eligible2026Freshers.some(j => j.id === 'src-gh-cloudsek-6222340004')).toBe(false)
    expect(digest.eligible2026Freshers.some(j => j.id === 'src-greenhouse-canonical-8249005')).toBe(true)

    // Confirm closed job is NOT in active India recommendations
    expect(digest.indiaEligibleRoles.some(j => j.id === 'src-gh-cloudsek-6222340004')).toBe(false)

    // Confirm closed job is present in confirmedClosedJobs
    expect(digest.confirmedClosedJobs.some(j => j.id === 'src-gh-cloudsek-6222340004')).toBe(true)
  })

  it('bounds Markdown report sections while preserving complete digest arrays and counts', () => {
    const manyJobs = Array.from({ length: 150 }, (_, index) => ({
      ...baseJob,
      id: `digest-large-${index}`,
      sourceJobId: `digest-large-${index}`,
      title: `Graduate Software Engineer ${index}`,
    }))
    const digest = generateDailyDigest(manyJobs, [], mockSyncReport, 'large-digest')
    const markdown = formatDigestAsMarkdown(digest)

    expect(digest.newlyDiscoveredJobs).toHaveLength(150)
    expect(digest.eligible2026Freshers).toHaveLength(150)
    expect(digest.indiaEligibleRoles).toHaveLength(150)
    expect(digest.summaryCounts.newlyDiscoveredCount).toBe(150)
    expect(markdown).toContain('Long sections show at most 100 entries')
    expect(markdown.length).toBeLessThan(500_000)
  })

  it('keeps the GitHub step summary small even with very long source errors', () => {
    const digest = generateDailyDigest([], [], {
      ...mockSyncReport,
      outcome: 'partial_failure',
      scans: Array.from({ length: 150 }, (_, index) => ({
        ...mockSyncReport.scans[0],
        id: `scan-${index}`,
        sourceId: `source-${index}`,
        sourceName: `Source ${index}`,
        outcome: 'failed' as const,
        errorDetails: 'connector error '.repeat(1000),
      })),
    }, 'large-summary')
    const summary = formatDigestForGitHubStepSummary(digest)

    expect(summary.length).toBeLessThan(10_000)
    expect(summary).toContain('Source failures (first 10)')
    expect(summary).toContain('additional failures')
  })
})
