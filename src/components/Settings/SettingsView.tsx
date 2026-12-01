import React, { useState } from 'react'
import {
  Save,
  RotateCcw,
  Database,
  GraduationCap,
  ShieldCheck,
  CheckCircle,
} from 'lucide-react'
import type { CandidatePreferences } from '../../types/application'

interface SettingsViewProps {
  preferences: CandidatePreferences
  onUpdatePreferences: (prefs: Partial<CandidatePreferences>) => Promise<void>
  onResetPersonalData: () => Promise<void>
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  onUpdatePreferences,
  onResetPersonalData,
}) => {
  const [gradYear, setGradYear] = useState(preferences.targetGraduationYear)
  const [experienceYears, setExperienceYears] = useState(preferences.currentExperienceYears)
  const [allowWorldwide, setAllowWorldwide] = useState(preferences.allowWorldwideRemote)
  const [highlightFreshers, setHighlightFreshers] = useState(preferences.highlightFreshersOnly)
  const [savedSuccess, setSavedSuccess] = useState(false)

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault()
    await onUpdatePreferences({
      targetGraduationYear: Number(gradYear),
      currentExperienceYears: Number(experienceYears),
      allowWorldwideRemote: allowWorldwide,
      highlightFreshersOnly: highlightFreshers,
    })
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 3000)
  }

  return (
    <div className="view-content-area" style={{ maxWidth: '800px' }}>
      <div>
        <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
          Candidate Profile & Discovery Settings
        </h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Manage your job-search preferences and understand where your personal JobRadar data is stored.
        </p>
      </div>

      {/* Candidate Preferences Form */}
      <form
        onSubmit={handleSavePreferences}
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
          <GraduationCap size={18} color="var(--accent-cyan)" />
          <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Candidate Targeting Criteria
          </h3>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Target Graduation Year
            </label>
            <input
              type="number"
              value={gradYear}
              onChange={e => setGradYear(Number(e.target.value))}
              className="search-input"
              style={{ padding: '8px 12px' }}
              min={2024}
              max={2030}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Current Experience (Years)
            </label>
            <input
              type="number"
              value={experienceYears}
              onChange={e => setExperienceYears(Number(e.target.value))}
              className="search-input"
              style={{ padding: '8px 12px' }}
              min={0}
              max={5}
              step={0.5}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '4px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-primary)' }}>
            <input
              type="checkbox"
              checked={allowWorldwide}
              onChange={e => setAllowWorldwide(e.target.checked)}
              style={{ accentColor: 'var(--accent-cyan)', width: '16px', height: '16px' }}
            />
            <span>Include worldwide remote positions where Indian candidates are eligible</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-primary)' }}>
            <input
              type="checkbox"
              checked={highlightFreshers}
              onChange={e => setHighlightFreshers(e.target.checked)}
              style={{ accentColor: 'var(--accent-cyan)', width: '16px', height: '16px' }}
            />
            <span>Highlight fresher and 0-year openings automatically</span>
          </label>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
          {savedSuccess && (
            <span style={{ fontSize: '12px', color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <CheckCircle size={14} />
              Saved to local storage
            </span>
          )}
          <button type="submit" className="btn-primary">
            <Save size={14} />
            <span>Save Profile Criteria</span>
          </button>
        </div>
      </form>

      {/* Current storage and privacy behavior */}
      <div
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
          <Database size={18} color="var(--accent-emerald)" />
          <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Data Storage & Privacy
          </h3>
        </div>

        <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
          <p>
            JobRadar downloads published job listings from its public feed. Your saved jobs, application stages, notes, and candidate preferences are stored in this browser's local storage.
          </p>
          <p style={{ marginTop: '6px' }}>
            Personal data is not synced to a JobRadar account or backed up to a cloud database. It is available only in this browser profile on this device. Clearing this site's browser data can permanently remove it.
          </p>
          <p style={{ marginTop: '6px' }}>
            You can export saved jobs as JSON from the Saved Jobs section. Application tracker notes and candidate preferences do not currently have an export feature.
          </p>
        </div>
      </div>

      {/* Reset State Control */}
      <div
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <h4 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Personal data
          </h4>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Delete bookmarks, application tracking records, notes, and custom preferences stored in this browser.
            JobRadar reloads the public job feed and keeps local source status and scan history.
          </p>
        </div>
        <button
          className="btn-secondary"
          onClick={onResetPersonalData}
          style={{ color: 'var(--accent-amber)', borderColor: 'rgba(245, 158, 11, 0.3)' }}
        >
          <RotateCcw size={14} />
          <span>Reset Personal Data</span>
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
        <ShieldCheck size={14} />
        <span>JobRadar operates strictly for personal use. No tracking, cookies, or public registration.</span>
      </div>
    </div>
  )
}
