import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SettingsView } from './SettingsView'
import type { CandidatePreferences } from '../../types/application'

const preferences: CandidatePreferences = {
  targetGraduationYear: 2026,
  currentExperienceYears: 0,
  primaryRoles: ['Software Engineer'],
  preferredLocations: ['India'],
  allowWorldwideRemote: true,
  highlightFreshersOnly: false,
}

describe('SettingsView storage disclosure', () => {
  it('describes the current browser-local storage behavior without promising an unimplemented cloud backend', () => {
    render(
      <SettingsView
        preferences={preferences}
        onUpdatePreferences={vi.fn().mockResolvedValue(undefined)}
        onResetData={vi.fn().mockResolvedValue(undefined)}
      />
    )

    expect(screen.getByText(/saved jobs, application stages, notes, and candidate preferences are stored in this browser's local storage/i)).toBeInTheDocument()
    expect(screen.getByText(/not synced to a JobRadar account or backed up to a cloud database/i)).toBeInTheDocument()
    expect(screen.getByText(/Application tracker notes and candidate preferences do not currently have an export feature/i)).toBeInTheDocument()
    expect(screen.queryByText(/Supabase/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/₹0\/month/i)).not.toBeInTheDocument()
  })
})
