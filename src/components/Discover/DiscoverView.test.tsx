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
    fireEvent.change(searchInput, { target: { value: 'Google' } })

    expect(screen.getByText('Google India')).toBeInTheDocument()
    expect(screen.queryByText('GitLab')).not.toBeInTheDocument()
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
})
