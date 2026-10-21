import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DiscoverView } from './DiscoverView'
import { DEMO_JOBS } from '../../data/mockJobs'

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

