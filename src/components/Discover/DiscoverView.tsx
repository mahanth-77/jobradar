import React, { useState, useMemo } from 'react'
import {
  Search,
  SlidersHorizontal,
  X,
  RotateCcw,
  AlertCircle,
} from 'lucide-react'
import type {
  JobListing,
  JobCategory,
  ExperienceLevel,
  RemoteEligibility,
  VerificationStatus,
  EmploymentType,
} from '../../types/job'
import { JobCard } from './JobCard'
import { JobDetailDrawer } from './JobDetailDrawer'

interface DiscoverViewProps {
  jobs: JobListing[]
  savedJobIds: string[]
  onToggleSave: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
}

const CATEGORY_OPTIONS: { id: JobCategory; label: string }[] = [
  { id: 'software_engineer', label: 'Software / SDE' },
  { id: 'java_backend', label: 'Java Backend' },
  { id: 'backend_developer', label: 'Backend Developer' },
  { id: 'fullstack_developer', label: 'Full-Stack' },
  { id: 'frontend_developer', label: 'Frontend' },
  { id: 'devops_platform', label: 'DevOps / Cloud' },
  { id: 'sdet_qa_automation', label: 'SDET / QA' },
  { id: 'internship_graduate_program', label: 'Internships' },
]

const EXPERIENCE_OPTIONS: { id: ExperienceLevel; label: string }[] = [
  { id: '2026_graduate', label: '2026 Batch Eligible' },
  { id: 'fresher_0_yoe', label: 'Fresher (0 YOE)' },
  { id: '0_to_1_yoe', label: '0–1 YOE' },
  { id: '1_to_2_yoe', label: '1–2 YOE' },
  { id: 'experienced_3_plus_yoe', label: '3+ YOE (Senior / Mid)' },
  { id: 'experience_not_specified', label: 'Experience not specified' },
]

const REMOTE_OPTIONS: { id: RemoteEligibility; label: string }[] = [
  { id: 'open_worldwide', label: 'Remote (Worldwide)' },
  { id: 'india_only', label: 'Remote (India Only)' },
  { id: 'not_remote', label: 'On-Site / Hybrid' },
]

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  jobs,
  savedJobIds,
  onToggleSave,
  onTrackApplication,
}) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategories, setSelectedCategories] = useState<JobCategory[]>([])
  const [selectedExperience, setSelectedExperience] = useState<ExperienceLevel[]>([])
  const [selectedRemote, setSelectedRemote] = useState<RemoteEligibility[]>([])
  const [selectedStatuses, setSelectedStatuses] = useState<VerificationStatus[]>([])
  const [selectedType, setSelectedType] = useState<EmploymentType | 'all'>('all')
  const [onlyIndiaEligible, setOnlyIndiaEligible] = useState(false)
  const [only2026OrFresher, setOnly2026OrFresher] = useState(false)
  const [onlyExactJobPages, setOnlyExactJobPages] = useState(false)
  const [provenanceFilter, setProvenanceFilter] = useState<'all' | 'live' | 'sample'>('all')
  const [sortBy, setSortBy] = useState<'newest' | 'employer'>('newest')
  const [currentPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 40

  const [activeJobForDrawer, setActiveJobForDrawer] = useState<JobListing | null>(null)

  const liveCount = jobs.filter(j => !j.isSampleData).length
  const sampleCount = jobs.filter(j => j.isSampleData).length

  // Toggle helpers
  const toggleCategory = (cat: JobCategory) => {
    setSelectedCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    )
    setCurrentPage(1)
  }

  const toggleExperience = (exp: ExperienceLevel) => {
    setSelectedExperience(prev =>
      prev.includes(exp) ? prev.filter(e => e !== exp) : [...prev, exp]
    )
    setCurrentPage(1)
  }

  const toggleRemote = (rem: RemoteEligibility) => {
    setSelectedRemote(prev =>
      prev.includes(rem) ? prev.filter(r => r !== rem) : [...prev, rem]
    )
    setCurrentPage(1)
  }

  const resetAllFilters = () => {
    setSearchQuery('')
    setSelectedCategories([])
    setSelectedExperience([])
    setSelectedRemote([])
    setSelectedStatuses([])
    setSelectedType('all')
    setOnlyIndiaEligible(false)
    setOnly2026OrFresher(false)
    setOnlyExactJobPages(false)
    setProvenanceFilter('all')
    setCurrentPage(1)
  }

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCategories.length > 0 ||
    selectedExperience.length > 0 ||
    selectedRemote.length > 0 ||
    selectedStatuses.length > 0 ||
    selectedType !== 'all' ||
    onlyIndiaEligible ||
    only2026OrFresher ||
    onlyExactJobPages ||
    provenanceFilter !== 'all'

  // Filter pipeline
  const filteredJobs = useMemo(() => {
    return jobs.filter(job => {
      // Search text query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matches =
          job.title.toLowerCase().includes(q) ||
          job.employer.toLowerCase().includes(q) ||
          job.location.toLowerCase().includes(q) ||
          job.tags.some(t => t.toLowerCase().includes(q)) ||
          (job.description && job.description.toLowerCase().includes(q))
        if (!matches) return false
      }

      // Category filter
      if (selectedCategories.length > 0 && !selectedCategories.includes(job.category)) {
        return false
      }

      // Experience level filter
      if (selectedExperience.length > 0 && !selectedExperience.includes(job.experienceLevel)) {
        return false
      }

      // Remote eligibility filter
      if (selectedRemote.length > 0 && !selectedRemote.includes(job.remoteEligibility)) {
        return false
      }

      // Verification status filter
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(job.verificationStatus)) {
        return false
      }

      // Employment type filter
      if (selectedType !== 'all' && job.employmentType !== selectedType) {
        return false
      }

      // India eligible shortcut
      if (onlyIndiaEligible) {
        const canApplyFromIndia =
          job.allowedCountries.includes('India') ||
          job.remoteEligibility === 'open_worldwide' ||
          job.remoteEligibility === 'india_only'
        if (!canApplyFromIndia) return false
      }

      // 2026 or Fresher shortcut
      if (only2026OrFresher) {
        if (job.isExperienceUnspecified) return false
        if (job.experienceLevel === 'experienced_3_plus_yoe') return false
        if (job.eligibility.maxExperienceYearsRequired !== undefined && job.eligibility.maxExperienceYearsRequired > 2) return false
        const isEntry =
          job.experienceLevel === '2026_graduate' ||
          job.experienceLevel === 'fresher_0_yoe' ||
          job.experienceLevel === '0_to_1_yoe' ||
          job.experienceLevel === '1_to_2_yoe' ||
          job.eligibility.accepts2026Grads ||
          job.eligibility.acceptsFreshers
        if (!isEntry) return false
      }

      // Exact direct job page filter shortcut
      if (onlyExactJobPages && job.destinationType !== 'exact_job_page') {
        return false
      }

      // Provenance filter (Live API vs Demo Data)
      if (provenanceFilter === 'live' && job.isSampleData) {
        return false
      }
      if (provenanceFilter === 'sample' && !job.isSampleData) {
        return false
      }

      return true
    }).sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.firstDiscoveredAt).getTime() - new Date(a.firstDiscoveredAt).getTime()
      }
      return a.employer.localeCompare(b.employer)
    })
  }, [
    jobs,
    searchQuery,
    selectedCategories,
    selectedExperience,
    selectedRemote,
    selectedStatuses,
    selectedType,
    onlyIndiaEligible,
    only2026OrFresher,
    onlyExactJobPages,
    provenanceFilter,
    sortBy,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE))
  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredJobs.slice(start, start + PAGE_SIZE)
  }, [filteredJobs, currentPage])

  return (
    <div className="view-content-area">
      {/* URL Audit & Integrity Banner */}
      <div className="demo-banner">
        <div className="demo-banner-left">
          <AlertCircle size={16} />
          <span>
            <strong>Data Integrity & Provenance Active:</strong> Showing {liveCount} Live Ingested API opportunities (Greenhouse official boards) and {sampleCount} Demonstration records. Live listings feature confirmed direct employer application URLs.
          </span>
        </div>
        <span className="font-mono" style={{ fontSize: '11px', opacity: 0.8 }}>
          {filteredJobs.length} of {jobs.length} roles shown
        </span>
      </div>

      {/* Filter and Search Panel */}
      <div className="filter-panel">
        <div className="search-input-wrapper">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search roles, employers, skills (e.g. Java, Google, React, Docker)..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            id="job-search-input"
          />
          {searchQuery && (
            <button
              className="btn-ghost"
              style={{ position: 'absolute', right: '10px' }}
              onClick={() => setSearchQuery('')}
              aria-label="Clear search text"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* CSE Candidate Quick Match Filters */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '10px 14px', background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.15)', borderRadius: '8px' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Quick Match:
          </span>
          <button
            type="button"
            className={`filter-pill-btn ${(selectedCategories.includes('java_backend') || searchQuery.toLowerCase() === 'java') ? 'active' : ''}`}
            onClick={() => {
              if (selectedCategories.includes('java_backend') || searchQuery.toLowerCase() === 'java') {
                setSelectedCategories(prev => prev.filter(c => c !== 'java_backend'))
                if (searchQuery.toLowerCase() === 'java') setSearchQuery('')
              } else {
                setSelectedCategories(prev => [...prev.filter(c => c !== 'java_backend'), 'java_backend'])
                setSearchQuery('java')
              }
            }}
          >
            ☕ Java & Spring Boot
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${selectedCategories.includes('backend_developer') ? 'active' : ''}`}
            onClick={() => toggleCategory('backend_developer')}
          >
            ⚙ Backend Developer
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${onlyIndiaEligible ? 'active' : ''}`}
            onClick={() => setOnlyIndiaEligible(!onlyIndiaEligible)}
          >
            🇮🇳 India & Worldwide Remote
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${only2026OrFresher ? 'active' : ''}`}
            onClick={() => setOnly2026OrFresher(!only2026OrFresher)}
          >
            🎓 2026 Batch & Freshers
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${selectedCategories.includes('internship_graduate_program') ? 'active' : ''}`}
            onClick={() => toggleCategory('internship_graduate_program')}
          >
            💼 Internships
          </button>
        </div>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
            Job Category
          </div>
          <div className="filter-tags-row">
            {CATEGORY_OPTIONS.map(cat => {
              const active = selectedCategories.includes(cat.id)
              return (
                <button
                  key={cat.id}
                  className={`filter-pill-btn ${active ? 'active' : ''}`}
                  onClick={() => toggleCategory(cat.id)}
                >
                  {cat.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Experience Level Row */}
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
            Experience & Batch Requirements
          </div>
          <div className="filter-tags-row">
            {EXPERIENCE_OPTIONS.map(exp => {
              const active = selectedExperience.includes(exp.id)
              const isUnspecified = exp.id === 'experience_not_specified'
              return (
                <button
                  key={exp.id}
                  className={`filter-pill-btn ${active ? 'active' : ''}`}
                  style={isUnspecified ? { borderColor: active ? '#f59e0b' : 'rgba(245, 158, 11, 0.4)', color: active ? '#f59e0b' : undefined } : undefined}
                  onClick={() => toggleExperience(exp.id)}
                >
                  {exp.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Remote & Location Shortcuts Row */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
          <div className="filter-tags-row">
            {REMOTE_OPTIONS.map(rem => {
              const active = selectedRemote.includes(rem.id)
              return (
                <button
                  key={rem.id}
                  className={`filter-pill-btn ${active ? 'active' : ''}`}
                  onClick={() => toggleRemote(rem.id)}
                >
                  {rem.label}
                </button>
              )
            })}

            <button
              className={`filter-pill-btn ${only2026OrFresher ? 'active' : ''}`}
              onClick={() => setOnly2026OrFresher(!only2026OrFresher)}
              title="Shortcut to show only 2026 Graduate or Fresher eligible listings"
            >
              🎓 2026 / Fresher Only
            </button>

            <button
              className={`filter-pill-btn ${onlyIndiaEligible ? 'active' : ''}`}
              onClick={() => setOnlyIndiaEligible(!onlyIndiaEligible)}
              title="Filter to roles legal and available to candidates based in India"
            >
              🇮🇳 India Eligible
            </button>

            <button
              className={`filter-pill-btn ${onlyExactJobPages ? 'active' : ''}`}
              onClick={() => setOnlyExactJobPages(!onlyExactJobPages)}
              title="Filter strictly to confirmed exact job posting pages"
            >
              🎯 Direct Job Links Only
            </button>

            <button
              className={`filter-pill-btn ${provenanceFilter === 'live' ? 'active' : ''}`}
              onClick={() => setProvenanceFilter(provenanceFilter === 'live' ? 'all' : 'live')}
              title="Show only live ingested jobs from official APIs"
              style={provenanceFilter === 'live' ? { background: 'rgba(56, 189, 248, 0.2)', borderColor: 'var(--accent-cyan)', color: 'var(--accent-cyan)' } : {}}
            >
              📡 Live API ({liveCount})
            </button>

            <button
              className={`filter-pill-btn ${provenanceFilter === 'sample' ? 'active' : ''}`}
              onClick={() => setProvenanceFilter(provenanceFilter === 'sample' ? 'all' : 'sample')}
              title="Show only demonstration records"
            >
              📋 Demo Data ({sampleCount})
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sort by:</span>
            <select
              className="filter-select"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as 'newest' | 'employer')}
            >
              <option value="newest">Newly Discovered</option>
              <option value="employer">Employer Name</option>
            </select>

            {hasActiveFilters && (
              <button
                className="btn-ghost"
                onClick={resetAllFilters}
                style={{ color: 'var(--accent-rose)' }}
                title="Clear all active filters"
              >
                <RotateCcw size={13} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Result Count and Active Indicators */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Showing <strong>{filteredJobs.length}</strong> matching software engineering opportunities
        </div>
        {hasActiveFilters && (
          <div style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
            Filtered Results
          </div>
        )}
      </div>

      {/* Jobs Grid or Empty State */}
      {filteredJobs.length === 0 ? (
        <div
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            background: 'var(--bg-surface)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <SlidersHorizontal size={36} color="var(--text-muted)" />
          <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
            No opportunities match your selected criteria
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '440px' }}>
            Try broadening your search query, selecting additional categories, or clearing remote and experience filters.
          </p>
          <button className="btn-secondary" onClick={resetAllFilters} style={{ marginTop: '8px' }}>
            <RotateCcw size={14} />
            <span>Clear All Active Filters</span>
          </button>
        </div>
      ) : (
        <>
          <div className="job-cards-grid">
            {paginatedJobs.map(job => (
              <JobCard
                key={job.id}
                job={job}
                isSaved={savedJobIds.includes(job.id)}
                onToggleSave={onToggleSave}
                onSelectJob={setActiveJobForDrawer}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                marginTop: '24px',
                padding: '12px 18px',
                background: 'var(--bg-surface)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Showing <strong>{(currentPage - 1) * PAGE_SIZE + 1}</strong> –{' '}
                <strong>{Math.min(currentPage * PAGE_SIZE, filteredJobs.length)}</strong> of{' '}
                <strong>{filteredJobs.length}</strong> opportunities
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  style={{
                    opacity: currentPage === 1 ? 0.4 : 1,
                    cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                    padding: '6px 14px',
                    fontSize: '12px',
                  }}
                >
                  Previous
                </button>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    padding: '6px 12px',
                    background: 'var(--bg-card)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  style={{
                    opacity: currentPage === totalPages ? 0.4 : 1,
                    cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                    padding: '6px 14px',
                    fontSize: '12px',
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Drawer */}
      <JobDetailDrawer
        job={activeJobForDrawer}
        isOpen={activeJobForDrawer !== null}
        isSaved={activeJobForDrawer ? savedJobIds.includes(activeJobForDrawer.id) : false}
        onClose={() => setActiveJobForDrawer(null)}
        onToggleSave={onToggleSave}
        onTrackApplication={jobId => {
          onTrackApplication(jobId)
          setActiveJobForDrawer(null)
        }}
      />
    </div>
  )
}
