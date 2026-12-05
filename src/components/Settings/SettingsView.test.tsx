import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

const renderSettings = (overrides: Partial<ComponentProps<typeof SettingsView>> = {}) => {
  const onUpdatePreferences = vi.fn().mockResolvedValue(undefined)
  const onResetPersonalData = vi.fn().mockResolvedValue(undefined)
  const result = render(
    <SettingsView
      preferences={preferences}
      onUpdatePreferences={onUpdatePreferences}
      onResetPersonalData={onResetPersonalData}
      {...overrides}
    />
  )
  return { ...result, onUpdatePreferences, onResetPersonalData }
}

describe('SettingsView', () => {
  it('shows the current browser storage behavior without promising cloud sync or backup', () => {
    renderSettings()

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Discovery preferences' })).toBeInTheDocument()
    expect(screen.getByText(/bookmarks, application records, notes, and candidate preferences stay in this browser profile/i)).toBeInTheDocument()
    expect(screen.getByText(/not synced to a JobRadar account or backed up to a cloud database/i)).toBeInTheDocument()
    expect(screen.getByText(/Saved jobs can be exported as JSON from Saved Jobs/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reset personal data/i })).toBeInTheDocument()
    expect(screen.queryByText(/Supabase/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/₹0\/month/i)).not.toBeInTheDocument()
  })

  it('persists only the existing candidate preference fields', async () => {
    const { onUpdatePreferences } = renderSettings()

    fireEvent.change(screen.getByLabelText('Target graduation year'), { target: { value: '2027' } })
    fireEvent.change(screen.getByLabelText('Current experience'), { target: { value: '1.5' } })
    fireEvent.click(screen.getByLabelText(/Include worldwide remote positions/i))
    fireEvent.click(screen.getByLabelText(/Highlight fresher and 0-year openings/i))
    fireEvent.click(screen.getByRole('button', { name: /save preferences/i }))

    await waitFor(() => {
      expect(onUpdatePreferences).toHaveBeenCalledWith({
        targetGraduationYear: 2027,
        currentExperienceYears: 1.5,
        allowWorldwideRemote: false,
        highlightFreshersOnly: true,
      })
    })
    expect(screen.getByText(/Preferences saved to this browser/i)).toBeInTheDocument()
  })

  it('reports a failed save and leaves the form available for retry', async () => {
    const onUpdatePreferences = vi.fn().mockRejectedValue(new Error('Storage unavailable'))
    renderSettings({ onUpdatePreferences })

    fireEvent.click(screen.getByRole('button', { name: /save preferences/i }))

    expect(await screen.findByText(/Could not save\. Your previous settings are unchanged/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save preferences/i })).toBeEnabled()
  })

  it('keeps reset as an explicit action delegated to the existing confirmation handler', () => {
    const { onResetPersonalData } = renderSettings()

    fireEvent.click(screen.getByRole('button', { name: /reset personal data/i }))
    expect(onResetPersonalData).toHaveBeenCalledOnce()
  })
})
