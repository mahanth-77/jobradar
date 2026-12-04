import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DiscoverView } from './DiscoverView'
import { DEMO_JOBS } from '../../data/mockJobs'
import type { JobListing } from '../../types/job'

describe('DiscoverView Component', () => {
  it('renders all demo jobs initially and displays the count', () => {
    const handleToggleSave = vi.fn()
    const handleTrackApp = vi.fn()

    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={handleToggleSave}
        onTrackApplication={handleTrackApp}
      />
    )

    expect(screen.getByText(/matching software engineering opportunities/i)).toBeInTheDocument()
    expect(screen.getByText('Google India')).toBeInTheDocument()
    expect(screen.getByText('Canonical')).toBeInTheDocument()
    expect(screen.getByText('GitLab')).toBeInTheDocument()
  })

  it('filters by search input when typing query', () => {
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    const searchInput = screen.getByPlaceholderText(/search roles, employers, skills/i)
    fireEvent.change(searchInput, { target: { value: 'Canonical' } })

    expect(screen.getByText('Canonical')).toBeInTheDocument()
    expect(screen.queryByText('Google India')).not.toBeInTheDocument()
  })

  it('accurately displays "Experience not specified" badge for jobs lacking explicit requirements', () => {
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    const unspecifiedBadges = screen.getAllByText('Experience not specified')
    expect(unspecifiedBadges.length).toBeGreaterThan(0)
  })

  it('filters strictly to exact direct job links when "Direct Job Links Only" is clicked', () => {
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    const directFilterBtn = screen.getByText(/Direct Job Links Only/i)
    fireEvent.click(directFilterBtn)

    // Confirmed exact jobs should be present
    expect(screen.getByText('Canonical')).toBeInTheDocument()
    expect(screen.getByText('GitLab')).toBeInTheDocument()

    // Generic homepages / search results should be filtered out
    expect(screen.queryByText('Google India')).not.toBeInTheDocument()
    expect(screen.queryByText('Amazon')).not.toBeInTheDocument()
  })

  it('labels generic homepages honestly with "Visit Company Careers" rather than misleading "Apply"', () => {
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    // Careers homepage destination should be labeled "Visit Company Careers"
    const careerVisitLinks = screen.getAllByText('Visit Company Careers')
    expect(careerVisitLinks.length).toBeGreaterThan(0)
  })

  it('toggles bookmark save button when clicked', () => {
    const handleToggleSave = vi.fn()
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={handleToggleSave}
        onTrackApplication={vi.fn()}
      />
    )

    const saveButtons = screen.getAllByTitle('Save job')
    fireEvent.click(saveButtons[0])
    expect(handleToggleSave).toHaveBeenCalled()
  })

  it('excludes closed jobs from 2026/Fresher shortcut and isolates them under Closed filter', () => {
    const closedJob: (typeof DEMO_JOBS)[0] = {
      ...DEMO_JOBS[0],
      id: 'job-closed-cloudsek',
      title: 'SDE Intern - Backend',
      employer: 'CloudSEK',
      verificationStatus: 'Closed',
      fresherCategory: 'eligible_internship',
    }

    const testJobs = [...DEMO_JOBS, closedJob]

    render(
      <DiscoverView
        jobs={testJobs}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    // 1. Click "2026 / Fresher Only" shortcut
    const fresherFilterBtn = screen.getByText(/2026 \/ Fresher Only/i)
    fireEvent.click(fresherFilterBtn)

    // Canonical (active 2026 graduate) should be present
    expect(screen.getByText('Canonical')).toBeInTheDocument()
    // CloudSEK (closed) must NOT be present
    expect(screen.queryByText('CloudSEK')).not.toBeInTheDocument()

    // Unclick "2026 / Fresher Only"
    fireEvent.click(fresherFilterBtn)

    // 2. Click "Inactive / Closed" status button
    const closedStatusBtn = screen.getByText(/Inactive \/ Closed/i)
    fireEvent.click(closedStatusBtn)

    // Now CloudSEK (closed) should be isolated
    expect(screen.getByText('CloudSEK')).toBeInTheDocument()
    // Active jobs should be filtered out
    expect(screen.queryByText('Canonical')).not.toBeInTheDocument()
  })

  it('filters specifically for 2026 Graduates when the dedicated 2026 Graduates filter is clicked', () => {
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    // Click the dedicated 2026 Graduates filter button
    const grad2026Btn = screen.getByTestId('filter-2026-graduates')
    fireEvent.click(grad2026Btn)

    // Canonical is 2026 Graduate eligible in mock jobs
    expect(screen.getByText('Canonical')).toBeInTheDocument()
  })

  it('pre-populates search query when initialSearchQuery prop is provided from Company Directory', () => {
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        initialSearchQuery="GitLab"
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    expect(screen.getByText('GitLab')).toBeInTheDocument()
    expect(screen.queryByText('Canonical')).not.toBeInTheDocument()
  })
})

const softwareJob = (overrides: Partial<JobListing>): JobListing => ({
  id: overrides.id || 'job-stage1',
  sourceJobId: overrides.sourceJobId || 'src-1',
  title: overrides.title || 'Software Engineer',
  employer: overrides.employer || 'Example',
  description: overrides.description || 'Software engineering role.',
  category: overrides.category || 'software_engineer',
  experienceLevel: overrides.experienceLevel || 'experience_not_specified',
  experienceLabel: overrides.experienceLabel || 'Experience not specified',
  isExperienceUnspecified: overrides.isExperienceUnspecified ?? true,
  eligibility: overrides.eligibility || {
    summary: 'Experience not stated.',
    sourceQuote: 'No experience requirement stated.',
    accepts2026Grads: false,
    acceptsFreshers: false,
  },
  fresherCategory: overrides.fresherCategory,
  employmentType: overrides.employmentType || 'full_time',
  workArrangement: overrides.workArrangement || 'remote',
  location: overrides.location || 'Bengaluru',
  remoteEligibility: overrides.remoteEligibility || 'india_only',
  allowedCountries: overrides.allowedCountries || ['India'],
  originalSourceUrl: overrides.originalSourceUrl || 'https://example.com/jobs/1',
  employerApplyUrl: overrides.employerApplyUrl || 'https://example.com/jobs/1',
  destinationType: overrides.destinationType || 'exact_job_page',
  sourceName: overrides.sourceName || 'Example',
  sourceId: overrides.sourceId || 'src-example',
  isSampleData: overrides.isSampleData ?? false,
  firstDiscoveredAt: overrides.firstDiscoveredAt || '2026-11-23T00:00:00.000Z',
  lastCheckedAt: overrides.lastCheckedAt || '2026-11-23T00:00:00.000Z',
  lastChangedAt: overrides.lastChangedAt || '2026-11-23T00:00:00.000Z',
  verificationStatus: overrides.verificationStatus || 'Verified',
  lastVerificationResult: overrides.lastVerificationResult || 'Confirmed active',
  tags: overrides.tags || ['Software'],
})

describe('DiscoverView default all-experience feed', () => {
  const senior = softwareJob({
    id: 'job-senior',
    title: 'Senior Backend Engineer',
    employer: 'SeniorCorp',
    experienceLevel: 'experienced_3_plus_yoe',
    experienceLabel: 'Excluded >2 YOE',
    isExperienceUnspecified: false,
    fresherCategory: 'not_fresher_eligible',
    eligibility: {
      summary: 'Requires 5+ years.',
      sourceQuote: '5+ years of backend experience.',
      accepts2026Grads: false,
      acceptsFreshers: false,
      maxExperienceYearsRequired: 5,
    },
  })
  const staff = softwareJob({
    id: 'job-staff',
    title: 'Staff Software Engineer',
    employer: 'StaffCorp',
    experienceLevel: 'experienced_3_plus_yoe',
    experienceLabel: 'Excluded >2 YOE',
    isExperienceUnspecified: false,
    fresherCategory: 'not_fresher_eligible',
  })
  const unknown = softwareJob({
    id: 'job-unknown',
    title: 'Software Engineer',
    employer: 'UnknownCorp',
    experienceLevel: 'experience_not_specified',
    fresherCategory: 'experience_not_specified',
  })
  const manual = softwareJob({
    id: 'job-manual',
    title: 'Software Engineer, New Grad',
    employer: 'ManualCorp',
    experienceLevel: 'experienced_3_plus_yoe',
    experienceLabel: 'Manual review',
    isExperienceUnspecified: false,
    fresherCategory: 'not_fresher_eligible',
    eligibility: {
      summary: 'Title says new grad but description requires 4 years.',
      sourceQuote: '4+ years required.',
      accepts2026Grads: false,
      acceptsFreshers: false,
      maxExperienceYearsRequired: 4,
      isAmbiguous: true,
    },
  })
  const early = softwareJob({
    id: 'job-early',
    title: 'Graduate Software Engineer',
    employer: 'EarlyCorp',
    experienceLevel: '2026_graduate',
    experienceLabel: '2026 Batch Eligible',
    isExperienceUnspecified: false,
    fresherCategory: 'confirmed_fresher_new_grad',
    eligibility: {
      summary: '2026 graduates.',
      sourceQuote: '2026 graduates welcome.',
      accepts2026Grads: true,
      acceptsFreshers: true,
      maxExperienceYearsRequired: 0,
    },
  })
  const jobs = [senior, staff, unknown, manual, early]

  const renderFeed = () => render(
    <DiscoverView
      jobs={jobs}
      savedJobIds={[]}
      onToggleSave={vi.fn()}
      onTrackApplication={vi.fn()}
    />
  )

  it('shows senior, staff, unknown-experience, and manual-review software jobs by default', () => {
    renderFeed()
    expect(screen.getByText('SeniorCorp')).toBeInTheDocument()
    expect(screen.getByText('StaffCorp')).toBeInTheDocument()
    expect(screen.getByText('UnknownCorp')).toBeInTheDocument()
    expect(screen.getByText('ManualCorp')).toBeInTheDocument()
    expect(screen.getByText('EarlyCorp')).toBeInTheDocument()
    expect(screen.getByText(/All software jobs/i)).toBeInTheDocument()
  })

  it('applies the existing early-career predicate when Early-career jobs only is turned on', () => {
    renderFeed()
    fireEvent.click(screen.getByTestId('filter-early-career-only'))
    expect(screen.getByText('EarlyCorp')).toBeInTheDocument()
    expect(screen.getByText('UnknownCorp')).toBeInTheDocument()
    expect(screen.queryByText('SeniorCorp')).not.toBeInTheDocument()
    expect(screen.queryByText('StaffCorp')).not.toBeInTheDocument()
    expect(screen.queryByText('ManualCorp')).not.toBeInTheDocument()
    expect(screen.getByTestId('filter-early-career-only')).toHaveClass('active')
    expect(screen.getByText(/Senior and manual-review roles are hidden/i)).toBeInTheDocument()
  })

  it('keeps the fresher metric count identical to the Freshers shortcut results', () => {
    const confirmedGraduate = softwareJob({
      id: 'job-confirmed-graduate',
      title: 'Graduate Software Engineer',
      employer: 'GraduateCorp',
      experienceLevel: 'fresher_0_yoe',
      experienceLabel: 'Confirmed fresher/new-grad',
      isExperienceUnspecified: false,
      fresherCategory: 'confirmed_fresher_new_grad',
      eligibility: {
        summary: 'Open to graduates with zero years of experience.',
        sourceQuote: '0 years experience required.',
        accepts2026Grads: false,
        acceptsFreshers: true,
        maxExperienceYearsRequired: 0,
      },
    })
    const conflictingInternship = softwareJob({
      id: 'job-conflicting-internship',
      title: 'Software Engineering Intern',
      employer: 'InternshipCorp',
      category: 'internship_graduate_program',
      employmentType: 'internship',
      experienceLevel: 'fresher_0_yoe',
      experienceLabel: 'Confirmed fresher/new-grad',
      isExperienceUnspecified: false,
      fresherCategory: 'confirmed_fresher_new_grad',
      eligibility: {
        summary: 'Current student enrollment required.',
        sourceQuote: 'Must be currently enrolled in a degree program.',
        accepts2026Grads: false,
        acceptsFreshers: true,
        maxExperienceYearsRequired: 0,
      },
    })

    render(
      <DiscoverView
        jobs={[confirmedGraduate, conflictingInternship]}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    const fresherMetric = screen.getByText('Confirmed fresher (0 YOE)')
    expect(fresherMetric.parentElement).toHaveTextContent('1')

    fireEvent.click(fresherMetric)
    expect(screen.getByText('GraduateCorp')).toBeInTheDocument()
    expect(screen.queryByText('InternshipCorp')).not.toBeInTheDocument()
  })

  const graduateEvidence = {
    summary: 'Open to new graduates.', sourceQuote: 'No experience required.',
    acceptsFreshers: true, accepts2026Grads: false,
  }

  it('counts the searched Freshers population across pages and sort orders', () => {
    const jobs = Array.from({ length: 42 }, (_, i) => softwareJob({
      id: String(i),
      employer: i === 41 ? 'Other' : `Match ${String(40 - i).padStart(2, '0')}`,
      experienceLevel: 'fresher_0_yoe',
      experienceLabel: 'Confirmed fresher/new-grad',
      isExperienceUnspecified: false,
      eligibility: graduateEvidence,
      employmentType: i === 40 ? 'full_time' : 'graduate_program',
    }))
    render(<DiscoverView jobs={jobs} savedJobIds={[]} onToggleSave={vi.fn()} onTrackApplication={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText(/search roles/i), { target: { value: 'Match' } })
    fireEvent.click(screen.getByRole('button', { name: /Freshers \(0 YOE\) \(41\)/ }))
    expect(screen.getByText('41 of 42 roles shown')).toBeInTheDocument()
    expect(screen.getAllByTitle('Save job')).toHaveLength(40)
    fireEvent.click(screen.getByText('Next'))
    expect(screen.getByText('Match 00')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'employer' } })
    expect(screen.getByText('Match 40')).toBeInTheDocument()
    expect(screen.getByText('41 of 42 roles shown')).toBeInTheDocument()
    fireEvent.click(screen.getByText(/Full-Time Roles/))
    expect(screen.getByText('1 of 42 roles shown')).toBeInTheDocument()
    expect(screen.getByText('Match 00')).toBeInTheDocument()
    expect(screen.getByText(/Freshers \(0 YOE\) \(1\)/)).toBeInTheDocument()
  })

  it('uses internship evidence and legacy levels across classification chips', () => {
    const graduate = softwareJob({
      employer: 'GraduateCorp',
      experienceLevel: 'fresher_0_yoe',
      isExperienceUnspecified: false,
      eligibility: graduateEvidence,
      experienceLabel: 'Confirmed fresher/new-grad',
    })
    const intern: JobListing = {
      ...graduate,
      id: 'intern',
      employer: 'StudentCorp',
      experienceLabel: 'Internship — enrollment required',
      fresherCategory: 'confirmed_fresher_new_grad',
    }
    render(<DiscoverView jobs={[graduate, intern]} savedJobIds={[]} onToggleSave={vi.fn()} onTrackApplication={vi.fn()} />)
    for (const name of ['🎓 Confirmed fresher/new-grad', 'Fresher (0 YOE)']) {
      const chip = screen.getByRole('button', { name })
      fireEvent.click(chip)
      expect(screen.getByText('GraduateCorp')).toBeInTheDocument()
      expect(screen.queryByText('StudentCorp')).not.toBeInTheDocument()
      fireEvent.click(chip)
    }
    fireEvent.click(screen.getByRole('button', { name: '🎒 Internships (1)' }))
    expect(screen.getByText('StudentCorp')).toBeInTheDocument()
    expect(screen.queryByText('GraduateCorp')).not.toBeInTheDocument()
  })

  it('restores all relevant software jobs when the early-career filter is turned off', () => {
    renderFeed()
    const toggle = screen.getByTestId('filter-early-career-only')
    fireEvent.click(toggle)
    fireEvent.click(toggle)
    expect(screen.getByText('SeniorCorp')).toBeInTheDocument()
    expect(screen.getByText('StaffCorp')).toBeInTheDocument()
    expect(screen.getByText('UnknownCorp')).toBeInTheDocument()
    expect(screen.getByText('ManualCorp')).toBeInTheDocument()
    expect(screen.getByText('EarlyCorp')).toBeInTheDocument()
  })
})



describe('Requisition Index Discover presentation', () => {
  it('puts a labeled search entry point before filters and the opportunity list', () => {
    const { container } = render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: 'Find your next opportunity.' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Search opportunities' })).toBeInTheDocument()

    const search = container.querySelector('.index-search-hero')
    const filters = container.querySelector('.index-filter-panel')
    const results = container.querySelector('.job-cards-grid')
    expect(search).not.toBeNull()
    expect(filters).not.toBeNull()
    expect(results).not.toBeNull()
    expect(search!.compareDocumentPosition(filters!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(filters!.compareDocumentPosition(results!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('opens job details from the native job-title button', () => {
    render(
      <DiscoverView
        jobs={DEMO_JOBS}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    const title = screen.getByRole('button', { name: DEMO_JOBS[0].title })
    fireEvent.click(title)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})


describe('Requisition Index job detail evidence', () => {
  it('organizes role, eligibility, location, verification and source evidence without losing actions', () => {
    const job = {
      ...softwareJob({
        id: 'detail-evidence-job',
        title: 'Platform Software Engineer',
        employer: 'Evidence Corp',
        originalSourceUrl: 'https://example.com/careers/platform-role',
        employerApplyUrl: 'https://example.com/apply/platform-role',
      }),
      verificationRecord: {
        originalUrl: 'https://example.com/careers/platform-role',
        finalUrl: 'https://example.com/careers/platform-role',
        checkedAt: '2026-12-03T10:00:00.000Z',
        httpStatus: 200,
        responseType: 'success_confirmed' as const,
        destinationType: 'exact_job_page' as const,
        isExactJobConfirmed: true,
        isSampleData: false,
        evidenceDetails: 'Official job page returned a successful response.',
      },
    }
    const onToggleSave = vi.fn()
    const onTrackApplication = vi.fn()

    render(
      <DiscoverView
        jobs={[job]}
        savedJobIds={[]}
        onToggleSave={onToggleSave}
        onTrackApplication={onTrackApplication}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: job.title }))

    const dialog = screen.getByRole('dialog', { name: job.title })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('Role Overview')).toBeInTheDocument()
    expect(screen.getByText('Eligibility & Evidence Verification')).toBeInTheDocument()
    expect(screen.getByText('Geographic & India Eligibility')).toBeInTheDocument()
    expect(screen.getByText('Provenance & Source Integrity')).toBeInTheDocument()
    expect(screen.getByText('Source ID').nextElementSibling).toHaveTextContent(job.sourceId)
    expect(screen.getByText('URL check result').nextElementSibling).toHaveTextContent('success confirmed')
    expect(screen.getByText('HTTP response').nextElementSibling).toHaveTextContent('200')
    expect(screen.getByRole('link', { name: job.originalSourceUrl })).toHaveAttribute('href', job.originalSourceUrl)
    expect(screen.getByRole('link', { name: job.employerApplyUrl })).toHaveAttribute('href', job.employerApplyUrl)

    fireEvent.click(screen.getByRole('button', { name: /Save Opportunity/i }))
    expect(onToggleSave).toHaveBeenCalledWith(job.id)
    fireEvent.click(screen.getByRole('button', { name: /Track in Pipeline/i }))
    expect(onTrackApplication).toHaveBeenCalledWith(job.id)
  })

  it('does not invent independent URL-check history when no matching record exists', () => {
    const job = softwareJob({
      id: 'detail-no-check',
      originalSourceUrl: 'https://example.com/careers/no-check',
      employerApplyUrl: 'https://example.com/careers/no-check',
    })

    render(
      <DiscoverView
        jobs={[job]}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: job.title }))
    expect(screen.getByText('Independent URL check').nextElementSibling).toHaveTextContent('No independent check recorded')
  })
})


describe('Requisition Index job detail keyboard behavior', () => {
  it('closes on Escape and restores focus to the job title', () => {
    const job = softwareJob({ id: 'detail-escape', title: 'Keyboard Accessible Engineer' })
    render(
      <DiscoverView
        jobs={[job]}
        savedJobIds={[]}
        onToggleSave={vi.fn()}
        onTrackApplication={vi.fn()}
      />
    )

    const titleButton = screen.getByRole('button', { name: job.title })
    titleButton.focus()
    fireEvent.click(titleButton)
    expect(screen.getByRole('dialog', { name: job.title })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close details' })).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: job.title })).not.toBeInTheDocument()
    expect(titleButton).toHaveFocus()
  })
})
