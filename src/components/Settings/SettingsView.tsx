import React, { useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Database,
  GraduationCap,
  Globe2,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react'
import type { CandidatePreferences } from '../../types/application'

interface SettingsViewProps {
  preferences: CandidatePreferences
  onUpdatePreferences: (prefs: Partial<CandidatePreferences>) => Promise<void>
  onResetPersonalData: () => Promise<void>
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  onUpdatePreferences,
  onResetPersonalData,
}) => {
  const [gradYear, setGradYear] = useState(preferences.targetGraduationYear)
  const [experienceYears, setExperienceYears] = useState(preferences.currentExperienceYears)
  const [allowWorldwide, setAllowWorldwide] = useState(preferences.allowWorldwideRemote)
  const [highlightFreshers, setHighlightFreshers] = useState(preferences.highlightFreshersOnly)
  const [saveState, setSaveState] = useState<SaveState>('idle')

  const markEdited = () => {
    if (saveState !== 'idle') setSaveState('idle')
  }

  const handleSavePreferences = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaveState('saving')

    try {
      await onUpdatePreferences({
        targetGraduationYear: Number(gradYear),
        currentExperienceYears: Number(experienceYears),
        allowWorldwideRemote: allowWorldwide,
        highlightFreshersOnly: highlightFreshers,
      })
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }

  return (
    <div className="view-content-area requisition-settings-view">
      <header className="index-page-intro settings-page-intro">
        <div>
          <h1>Settings</h1>
          <p className="settings-intro-copy">
            Set the candidate criteria used by your JobRadar profile. Review how this browser stores your personal data before making changes.
          </p>
        </div>
      </header>

      <nav className="settings-jump" aria-label="Settings sections">
        <a href="#discovery-preferences">Discovery preferences</a>
        <a href="#local-data">Local data</a>
      </nav>
      <form id="discovery-preferences" className="settings-section settings-preferences" onSubmit={handleSavePreferences}>
        <div className="settings-section-heading">
          <div className="settings-section-icon"><UserRound size={17} aria-hidden="true" /></div>
          <div>
            <p className="settings-section-kicker">01 / CANDIDATE PROFILE</p>
            <h3>Discovery preferences</h3>
            <p>Keep these details aligned with the roles you want to evaluate.</p>
          </div>
        </div>

        <div className="settings-fields">
          <div className="settings-field">
            <label htmlFor="settings-graduation-year">Target graduation year</label>
            <div className="settings-input-wrap">
              <GraduationCap size={16} aria-hidden="true" />
              <input
                id="settings-graduation-year"
                name="targetGraduationYear"
                type="number"
                value={gradYear}
                onChange={event => { setGradYear(Number(event.target.value)); markEdited() }}
                min={2024}
                max={2030}
                step={1}
                required
                disabled={saveState === 'saving'}
              />
            </div>
            <span className="settings-field-hint">Used as your candidate profile reference</span>
          </div>

          <div className="settings-field">
            <label htmlFor="settings-experience">Current experience</label>
            <div className="settings-input-wrap">
              <SlidersHorizontal size={16} aria-hidden="true" />
              <input
                id="settings-experience"
                name="currentExperienceYears"
                type="number"
                value={experienceYears}
                onChange={event => { setExperienceYears(Number(event.target.value)); markEdited() }}
                min={0}
                max={5}
                step={0.5}
                required
                disabled={saveState === 'saving'}
              />
              <span className="settings-input-suffix">years</span>
            </div>
            <span className="settings-field-hint">Enter a value from 0 to 5, in half-year steps</span>
          </div>
        </div>

        <fieldset className="settings-options" disabled={saveState === 'saving'}>
          <legend>Discovery behavior</legend>
          <label className="settings-option">
            <span className="settings-option-icon"><Globe2 size={17} aria-hidden="true" /></span>
            <span className="settings-option-copy">
              <strong>Include worldwide remote positions</strong>
              <small>Include roles whose published eligibility allows candidates based in India.</small>
            </span>
            <input
              type="checkbox"
              checked={allowWorldwide}
              onChange={event => { setAllowWorldwide(event.target.checked); markEdited() }}
            />
          </label>
          <label className="settings-option">
            <span className="settings-option-icon"><GraduationCap size={17} aria-hidden="true" /></span>
            <span className="settings-option-copy">
              <strong>Highlight fresher and 0-year openings</strong>
              <small>Give early-career opportunities additional emphasis in your discovery experience.</small>
            </span>
            <input
              type="checkbox"
              checked={highlightFreshers}
              onChange={event => { setHighlightFreshers(event.target.checked); markEdited() }}
            />
          </label>
        </fieldset>

        <div className="settings-save-row">
          <div className="settings-save-feedback" aria-live="polite">
            {saveState === 'saved' && <span className="settings-feedback-success"><CheckCircle2 size={15} /> Preferences saved to this browser</span>}
            {saveState === 'error' && <span className="settings-feedback-error"><AlertCircle size={15} /> Could not save. Your previous settings are unchanged.</span>}
          </div>
          <button className="btn-primary settings-save-button" type="submit" disabled={saveState === 'saving'}>
            <Save size={15} aria-hidden="true" />
            {saveState === 'saving' ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </form>

      <section id="local-data" className="settings-section settings-storage" aria-labelledby="settings-storage-title">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><Database size={17} aria-hidden="true" /></div>
          <div>
            <p className="settings-section-kicker">02 / DATA & PRIVACY</p>
            <h3 id="settings-storage-title">Where your data lives</h3>
            <p>A plain-language record of the current storage behavior.</p>
          </div>
        </div>

        <div className="settings-storage-ledger">
          <div className="settings-storage-row">
            <span className="settings-storage-label">Published job catalog</span>
            <div><strong>Public JobRadar feed</strong><small>Listings are downloaded from the published feed.</small></div>
          </div>
          <div className="settings-storage-row">
            <span className="settings-storage-label">Personal records</span>
            <div><strong>This browser's local storage</strong><small>Bookmarks, application records, notes, and candidate preferences stay in this browser profile.</small></div>
          </div>
          <div className="settings-storage-row">
            <span className="settings-storage-label">Account sync / cloud backup</span>
            <div><strong>Not available</strong><small>Personal records are not synced to a JobRadar account or backed up to a cloud database. Clearing this site's browser data can permanently remove them.</small></div>
          </div>
          <div className="settings-storage-row">
            <span className="settings-storage-label">Export</span>
            <div><strong>Partially available</strong><small>Saved jobs can be exported as JSON from Saved Jobs. Application tracker notes and candidate preferences do not currently have an export feature.</small></div>
          </div>
        </div>
        <p className="settings-privacy-note"><ShieldCheck size={15} aria-hidden="true" /> This describes the app's current browser storage behavior; it is not a promise of cloud backup or cross-device recovery.</p>
      </section>

      <section className="settings-danger-zone" aria-labelledby="settings-reset-title">
        <div className="settings-danger-copy">
          <p className="settings-section-kicker">03 / DESTRUCTIVE ACTION</p>
          <h3 id="settings-reset-title">Reset personal data</h3>
          <p>Delete bookmarks, application tracking records, notes, and custom candidate preferences stored in this browser. The public job feed is reloaded; local source status and scan history are kept.</p>
        </div>
        <button className="btn-secondary settings-reset-button" type="button" onClick={() => { void onResetPersonalData() }}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset personal data
        </button>
      </section>
    </div>
  )
}
