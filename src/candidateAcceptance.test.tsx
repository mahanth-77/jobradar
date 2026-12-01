import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DiscoverView } from './components/Discover/DiscoverView'
import { DigestView } from './components/Digest/DigestView'
import { LocalJobRepository } from './services/storage/jobRepository'
import type { JobListing } from './types/job'
import type { DailyDigest } from './types/digest'

describe('Candidate Acceptance Testing (2026 BTech CSE India Profile)', () => {
  const zscalerJavaJob: JobListing = {
    id: 'src-gh-zscaler-5261571007',
    sourceJobId: '5261571007',
    title: 'Software Development Engineer - Java + Distributed Systems',
    employer: 'Zscaler',
    description: 'Looking for engineers with Java coding, distributed systems, SQL, Redis, and cloud services on AWS/Azure.',
    category: 'java_backend',
    experienceLevel: '1_to_2_yoe',
    experienceLabel: '1–2 YOE',
    isExperienceUnspecified: false,
    eligibility: {
      summary: 'Requires 2+ years of Java coding in enterprise systems. Open to BTech/BE graduates.',
      sourceQuote: '2+ years of experience in Java coding in a highly distributed and enterprise-scale environment',
      accepts2026Grads: false,
      acceptsFreshers: false,
      maxExperienceYearsRequired: 2,
    },
    employmentType: 'full_time',
    workArrangement: 'on_site',
    location: 'Hyderabad, IND',
    remoteEligibility: 'not_remote',
    allowedCountries: ['India'],
    originalSourceUrl: 'https://job-boards.greenhouse.io/zscaler/jobs/5261571007',
    employerApplyUrl: 'https://job-boards.greenhouse.io/zscaler/jobs/5261571007#app',
    destinationType: 'exact_job_page',
    applyDestinationType: 'exact_job_page',
    sourceName: 'Zscaler Greenhouse API',
    sourceId: 'src-gh-zscaler',
    isSampleData: false,
    firstDiscoveredAt: '2026-10-18T10:00:00Z',
    lastCheckedAt: '2026-10-19T14:30:00Z',
    lastChangedAt: '2026-10-18T10:00:00Z',
    verificationStatus: 'Verified',
    lastVerificationResult: 'Confirmed active exact posting on official Greenhouse API (Job ID: 5261571007).',
    tags: ['Zscaler', 'Java / Spring', '1–2 YOE', 'India'],
    fresherCategory: 'confirmed_0_to_2_yoe',
  }

  const canonicalGraduateJob: JobListing = {
    id: 'src-greenhouse-canonical-8249005',
    sourceJobId: '8249005',
    title: 'Graduate Software Engineer, Open Source and Linux, Canonical Ubuntu',
    employer: 'Canonical',
    description: 'Graduate programme for 2026 university graduates in Computer Science or STEM disciplines. Programming in Java, Python, Go, C++.',
    category: 'software_engineer',
    experienceLevel: '2026_graduate',
    experienceLabel: '2026 Batch Eligible',
    isExperienceUnspecified: false,
    eligibility: {
      summary: 'Undergraduate degree in CS or STEM discipline. 0 YOE required.',
      sourceQuote: 'We welcome candidates completing Bachelor’s or Master’s degrees who are passionate about open source.',
      accepts2026Grads: true,
      acceptsFreshers: true,
      maxExperienceYearsRequired: 0,
    },
    employmentType: 'graduate_program',
    workArrangement: 'remote',
    location: 'Home based - Worldwide',
    remoteEligibility: 'open_worldwide',
    allowedCountries: ['Worldwide', 'India'],
    originalSourceUrl: 'https://job-boards.greenhouse.io/canonical/jobs/8249005',
    employerApplyUrl: 'https://job-boards.greenhouse.io/canonical/jobs/8249005#app',
    destinationType: 'exact_job_page',
    applyDestinationType: 'exact_job_page',
    sourceName: 'Canonical Greenhouse API',
    sourceId: 'src-greenhouse-canonical',
    isSampleData: false,
    firstDiscoveredAt: '2026-10-18T10:00:00Z',
    lastCheckedAt: '2026-10-19T14:30:00Z',
    lastChangedAt: '2026-10-18T10:00:00Z',
    verificationStatus: 'Verified',
    lastVerificationResult: 'Confirmed active exact posting on official Greenhouse API (Job ID: 8249005).',
    tags: ['Canonical', '2026 Batch Eligible', 'software engineer', 'India'],
    fresherCategory: 'confirmed_fresher_new_grad',
  }

  const stripeInternJob: JobListing = {
    id: 'src-gh-stripe-8031833',
    sourceJobId: '8031833',
    title: 'Software Engineer, Intern',
    employer: 'Stripe',
    description: 'Internship for enrolled university students in Bengaluru. Working on core programmable financial infrastructure.',
    category: 'internship_graduate_program',
    experienceLevel: '2026_graduate',
    experienceLabel: 'Internship (Student)',
    isExperienceUnspecified: false,
    eligibility: {
      summary: 'At least 1 year of university education required. Current student enrollment mandatory.',
      sourceQuote: 'At least 1 year of university education, or equivalent work experience.',
      accepts2026Grads: true,
      acceptsFreshers: true,
      maxExperienceYearsRequired: 0,
    },
    employmentType: 'internship',
    workArrangement: 'hybrid',
    location: 'Bengaluru',
    remoteEligibility: 'not_remote',
    allowedCountries: ['India'],
    originalSourceUrl: 'https://stripe.com/jobs/search?gh_jid=8031833',
    employerApplyUrl: 'https://stripe.com/jobs/search?gh_jid=8031833#app',
    destinationType: 'exact_job_page',
    applyDestinationType: 'exact_job_page',
    sourceName: 'Stripe Greenhouse API',
    sourceId: 'src-gh-stripe',
    isSampleData: false,
    firstDiscoveredAt: '2026-10-18T10:00:00Z',
    lastCheckedAt: '2026-10-19T14:30:00Z',
    lastChangedAt: '2026-10-18T10:00:00Z',
    verificationStatus: 'Verified',
    lastVerificationResult: 'Confirmed active exact posting on official Greenhouse API (Job ID: 8031833).',
    tags: ['Stripe', 'Internship (Student)', 'software engineer', 'India'],
    fresherCategory: 'eligible_internship',
  }

  const cloudsekClosedJob: JobListing = {
    id: 'src-gh-cloudsek-6222340004',
    sourceJobId: '6222340004',
    title: 'SDE Intern - Backend',
    employer: 'CloudSEK',
    description: 'Backend engineering internship in Bengaluru.',
    category: 'backend_developer',
    experienceLevel: '2026_graduate',
    experienceLabel: 'Internship (Student)',
    isExperienceUnspecified: false,
    eligibility: {
      summary: 'Student internship program for enrolled university students.',
      sourceQuote: 'Student internship program for enrolled university students.',
      accepts2026Grads: true,
      acceptsFreshers: true,
      maxExperienceYearsRequired: 0,
    },
    employmentType: 'internship',
    workArrangement: 'hybrid',
    location: 'Bengaluru, Karnataka, India',
    remoteEligibility: 'not_remote',
    allowedCountries: ['India'],
    originalSourceUrl: 'https://job-boards.greenhouse.io/cloudsek/jobs/6222340004',
    employerApplyUrl: 'https://job-boards.greenhouse.io/cloudsek/jobs/6222340004#app',
    destinationType: 'exact_job_page',
    applyDestinationType: 'exact_job_page',
    sourceName: 'CloudSEK (GREENHOUSE)',
    sourceId: 'src-gh-cloudsek',
    isSampleData: false,
    firstDiscoveredAt: '2026-10-13T03:35:45-04:00',
    lastCheckedAt: '2026-10-19T15:10:00.000Z',
    lastChangedAt: '2026-10-19T15:10:00.000Z',
    verificationStatus: 'Closed',
    lastVerificationResult: 'Official Greenhouse API returned 404 Job not found. Requisition delisted.',
    closureEvidence: 'Requisition no longer present on official source portal.',
    tags: ['CloudSEK', 'India', 'Internship (Student)', 'backend developer'],
    fresherCategory: 'eligible_internship',
  }

  const allCandidateTestJobs = [
    zscalerJavaJob,
    canonicalGraduateJob,
    stripeInternJob,
    cloudsekClosedJob,
  ]

  beforeEach(() => {
    localStorage.clear()
  })

  it('filters properly for Java / Spring Boot and displays Zscaler with accurate requirements', () => {
    render(
      <DiscoverView
        jobs={allCandidateTestJobs}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    // Click '☕ Java & Spring Boot' Quick Match button
    const javaFilterBtn = screen.getByText('☕ Java & Spring Boot')
    fireEvent.click(javaFilterBtn)

    // Zscaler must be visible
    expect(screen.getByText('Zscaler')).toBeInTheDocument()
    expect(screen.getByText(/Software Development Engineer - Java \+ Distributed Systems/i)).toBeInTheDocument()

    // Canonical (Linux/systems without Java in title/category) should not match this search
    expect(screen.queryByText('Canonical')).not.toBeInTheDocument()
  })

  it('filters properly for 2026 Batch & Freshers, showing Canonical and excluding closed CloudSEK', () => {
    render(
      <DiscoverView
        jobs={allCandidateTestJobs}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    // Click '🎓 2026 Batch & Freshers' Quick Match button
    const fresherFilterBtn = screen.getByText('🎓 2026 Batch & Freshers')
    fireEvent.click(fresherFilterBtn)

    // Canonical (active 2026 graduate full-time) is visible
    expect(screen.getByText('Canonical')).toBeInTheDocument()
    // Stripe (student internship) is visible
    expect(screen.getByText('Stripe')).toBeInTheDocument()

    // CloudSEK is Closed, so it MUST NOT be shown in active fresher recommendations
    expect(screen.queryByText('CloudSEK')).not.toBeInTheDocument()
  })

  it('isolates closed jobs when Inactive / Closed filter is clicked and disables application link', () => {
    render(
      <DiscoverView
        jobs={allCandidateTestJobs}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    // Click '🔒 Inactive / Closed' filter
    const closedFilterBtn = screen.getByText(/Inactive \/ Closed/i)
    fireEvent.click(closedFilterBtn)

    // CloudSEK is now isolated
    expect(screen.getByText('CloudSEK')).toBeInTheDocument()
    expect(screen.getByText('Posting Closed')).toBeInTheDocument()

    // Active jobs are filtered out
    expect(screen.queryByText('Zscaler')).not.toBeInTheDocument()
    expect(screen.queryByText('Canonical')).not.toBeInTheDocument()
  })

  it('persists saved jobs and application tracking across reloads in LocalJobRepository', async () => {
    const repo = new LocalJobRepository()
    await repo.resetPersonalData()
    await repo.upsertJobs(allCandidateTestJobs)

    // 1. Bookmark Zscaler job
    await repo.toggleSaveJob('src-gh-zscaler-5261571007')
    const saved = await repo.getSavedJobIds()
    expect(saved).toContain('src-gh-zscaler-5261571007')

    // 2. Track Canonical application
    await repo.saveOrUpdateApplication({
      jobId: 'src-greenhouse-canonical-8249005',
      stage: 'applied',
      notes: 'Applied via official Greenhouse link on 2026-10-19',
    })
    const apps = await repo.getApplications()
    expect(apps.some(a => a.jobId === 'src-greenhouse-canonical-8249005' && a.stage === 'applied')).toBe(true)

    // 3. Simulate page refresh / new repository instance reading localStorage
    const refreshedRepo = new LocalJobRepository()
    const refreshedSaved = await refreshedRepo.getSavedJobIds()
    const refreshedApps = await refreshedRepo.getApplications()

    expect(refreshedSaved).toContain('src-gh-zscaler-5261571007')
    const canonicalApp = refreshedApps.find(a => a.jobId === 'src-greenhouse-canonical-8249005')
    expect(canonicalApp).toBeDefined()
    expect(canonicalApp?.job.title).toContain('Graduate Software Engineer')
    expect(canonicalApp?.notes).toBe('Applied via official Greenhouse link on 2026-10-19')
  })

  it('displays accurate digest sections separating active freshers from closed delistings', async () => {
    const mockDigest: DailyDigest = {
      scanId: 'scan-test-accept',
      generatedAt: '2026-10-19T15:00:00Z',
      scanPeriodStart: '2026-10-18T15:00:00Z',
      scanPeriodEnd: '2026-10-19T15:00:00Z',
      overallOutcome: 'success',
      sourcesAudited: [],
      sourceFailures: [],
      summaryCounts: {
        totalActiveJobs: 3,
        newlyDiscoveredCount: 1,
        eligible2026FreshersCount: 2,
        unspecifiedExperienceCount: 0,
        materiallyChangedCount: 0,
        confirmedClosedCount: 1,
        indiaEligibleCount: 3,
        sourceFailuresCount: 0,
      },
      eligible2026Freshers: [
        {
          id: 'src-greenhouse-canonical-8249005',
          sourceJobId: '8249005',
          sourceName: 'Canonical',
          title: 'Graduate Software Engineer, Open Source and Linux, Canonical Ubuntu',
          employer: 'Canonical',
          location: 'Home based - Worldwide',
          workArrangement: 'remote',
          remoteEligibility: 'open_worldwide',
          experienceLevel: '2026_graduate',
          experienceLabel: '2026 Batch Eligible',
          isExperienceUnspecified: false,
          accepts2026Grads: true,
          applyUrl: 'https://job-boards.greenhouse.io/canonical/jobs/8249005#app',
          discoveredAt: '2026-10-19T10:00:00Z',
        },
      ],
      indiaEligibleRoles: [],
      newlyDiscoveredJobs: [],
      materiallyChangedJobs: [],
      confirmedClosedJobs: [
        {
          id: 'src-gh-cloudsek-6222340004',
          sourceJobId: '6222340004',
          sourceName: 'CloudSEK',
          title: 'SDE Intern - Backend',
          employer: 'CloudSEK',
          location: 'Bengaluru, Karnataka, India',
          workArrangement: 'hybrid',
          remoteEligibility: 'not_remote',
          experienceLevel: '2026_graduate',
          experienceLabel: 'Internship (Student)',
          isExperienceUnspecified: false,
          accepts2026Grads: true,
          applyUrl: 'https://job-boards.greenhouse.io/cloudsek/jobs/6222340004#app',
          discoveredAt: '2026-10-13T10:00:00Z',
          closureEvidence: 'Requisition no longer present on official source portal.',
        },
      ],
      unspecifiedExperienceRoles: [],
    }

    localStorage.setItem('jobradar_latest_remote_digest', JSON.stringify(mockDigest))

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (typeof url === 'string' && url.includes('latest-digest.json')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockDigest),
          })
        }
        return Promise.resolve({ ok: false, status: 404 })
      })
    )

    try {
      render(
        <DigestView
          initialDigest={mockDigest}
          onToggleSaveJob={vi.fn()}
          onTrackApplication={vi.fn()}
          savedJobIds={[]}
        />
      )

      // Wait for async digest load
      await waitFor(() => {
        expect(screen.getByText('Active Verified')).toBeInTheDocument()
      }, { timeout: 4000 })

      // Check header KPI counts
      expect(screen.getAllByText('3').length).toBeGreaterThan(0)
      expect(screen.getByText('Confirmed Closed')).toBeInTheDocument()
      expect(screen.getByText('1')).toBeInTheDocument()

      // Active 2026 Freshers section includes Canonical
      expect(screen.getByText(/Graduate Software Engineer/i)).toBeInTheDocument()

      // Click '🔒 Closed' tab
      const closedTabBtn = screen.getByText(/Closed \(1\)/i)
      fireEvent.click(closedTabBtn)

      // Confirm CloudSEK is visible in closed tab
      expect(screen.getAllByText('CloudSEK').length).toBeGreaterThan(0)
      expect(screen.getByText(/Requisition no longer present on official source portal/i)).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
