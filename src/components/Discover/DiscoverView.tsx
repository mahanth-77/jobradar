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
  FresherCategory,
  RemoteEligibility,
  VerificationStatus,
  EmploymentType,
} from '../../types/job'
import {
  classifyJobFresherCategory,
  isIndiaEligible,
  isTargetEligibleRole,
  is2026GradEligible,
  isFresherEligible,
  is0To2YoeEligible,
  isInternshipEligible,
  isUnspecifiedExpEligible,
} from '../../services/verification/eligibilityClassifier'
import type { PublishedCatalogState } from '../../utils/publishedCatalog'
import { JobCard } from './JobCard'
import { JobDetailDrawer } from './JobDetailDrawer'

interface DiscoverViewProps {
  jobs: JobListing[]
  catalogState?: PublishedCatalogState
  onRetryCatalog?: () => void
  savedJobIds: string[]
  initialSearchQuery?: string
  onToggleSave: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
}

const CATEGORY_OPTIONS: { id: JobCategory; label: string }[] = [
  { id: 'java_backend', label: '☕ Java Backend / Spring Boot' },
  { id: 'backend_developer', label: '⚙ Backend (Go / Python / Node)' },
  { id: 'software_engineer', label: '💻 General Software / SDE' },
  { id: 'fullstack_developer', label: 'Full-Stack' },
  { id: 'frontend_developer', label: 'Frontend' },
  { id: 'devops_platform', label: 'DevOps / Cloud' },
  { id: 'sdet_qa_automation', label: 'SDET / QA' },
  { id: 'internship_graduate_program', label: '💼 SWE Internships' },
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

const FRESHER_CATEGORY_OPTIONS: { id: FresherCategory; label: string }[] = [
  { id: 'confirmed_fresher_new_grad', label: '🎓 Confirmed fresher/new-grad' },
  { id: 'confirmed_0_to_2_yoe', label: '💼 Early-career — experience required' },
  { id: 'eligible_internship', label: '🎒 Internship — enrollment required' },
  { id: 'experience_not_specified', label: '❓ Experience not specified' },
  { id: 'not_fresher_eligible', label: '🚫 Not Fresher-Eligible' },
]

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  jobs,
  catalogState = 'loaded',
  onRetryCatalog,
  savedJobIds,
  initialSearchQuery = '',
  onToggleSave,
  onTrackApplication,
}) => {
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery)
  const [selectedCategories, setSelectedCategories] = useState<JobCategory[]>([])
  const [selectedExperience, setSelectedExperience] = useState<ExperienceLevel[]>([])
  const [selectedFresherCategories, setSelectedFresherCategories] = useState<FresherCategory[]>([])
  const [selectedRemote, setSelectedRemote] = useState<RemoteEligibility[]>([])
  const [selectedStatuses, setSelectedStatuses] = useState<VerificationStatus[]>([])
  const [selectedType, setSelectedType] = useState<EmploymentType | 'all'>('all')
  const [onlyIndiaEligible, setOnlyIndiaEligible] = useState(false)
  const [onlyWorldwideRemote, setOnlyWorldwideRemote] = useState(false)
  const [only2026OrFresher, setOnly2026OrFresher] = useState(false)
  const [only2026Graduates, setOnly2026Graduates] = useState(false)
  const [onlyFreshers, setOnlyFreshers] = useState(false)
  const [only0To2Yoe, setOnly0To2Yoe] = useState(false)
  const [onlyInternships, setOnlyInternships] = useState(false)
  const [onlyUnspecified, setOnlyUnspecified] = useState(false)
  const [onlyTargetCriteria, setOnlyTargetCriteria] = useState(false)
  const [onlyJavaSpringBoot, setOnlyJavaSpringBoot] = useState(false)
  const [onlyExactJobPages, setOnlyExactJobPages] = useState(false)
  const [provenanceFilter, setProvenanceFilter] = useState<'all' | 'live' | 'sample'>('all')
  const [sortBy, setSortBy] = useState<'newest' | 'employer'>('newest')
  const [requestedPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 40

  React.useEffect(() => {
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery)
      setCurrentPage(1)
    }
  }, [initialSearchQuery])

  const metrics = useMemo(() => {
    const activeSWE = jobs.filter(j => j.verificationStatus !== 'Closed')
    const baseRoles = onlyTargetCriteria
      ? activeSWE.filter(j => isTargetEligibleRole(j))
      : activeSWE
    let confirmed0to2 = 0
    let unspecifiedExp = 0
    let notFresher = 0
    let indiaExplicit = 0
    let worldwideRemoteIndia = 0
    let graduates2026 = 0

    for (const job of baseRoles) {
      const cat = job.fresherCategory || classifyJobFresherCategory(job)
      if (cat === 'confirmed_0_to_2_yoe') confirmed0to2++
      else if (cat === 'experience_not_specified') unspecifiedExp++
      else if (cat === 'not_fresher_eligible') notFresher++

      if (is2026GradEligible(job)) {
        graduates2026++
      }

      if (isIndiaEligible(job)) {
        indiaExplicit++
      }

      if (job.remoteEligibility === 'open_worldwide' && isIndiaEligible(job)) {
        worldwideRemoteIndia++
      }
    }

    return {
      totalActiveSWE: baseRoles.length,
      graduates2026,
      confirmed0to2,
      unspecifiedExp,
      notFresher,
      indiaExplicit,
      worldwideRemoteIndia,
    }
  }, [jobs, onlyTargetCriteria])

  const [activeJobForDrawer, setActiveJobForDrawer] = useState<JobListing | null>(null)

  const liveCount = jobs.filter(j => !j.isSampleData).length
  const sampleCount = jobs.filter(j => j.isSampleData).length
  const closedCount = jobs.filter(j => j.verificationStatus === 'Closed').length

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

  const toggleFresherCategory = (cat: FresherCategory) => {
    setSelectedFresherCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    )
    setCurrentPage(1)
  }

  const toggleRemote = (rem: RemoteEligibility) => {
    setSelectedRemote(prev =>
      prev.includes(rem) ? prev.filter(r => r !== rem) : [...prev, rem]
    )
    setCurrentPage(1)
  }

  const toggleStatus = (status: VerificationStatus) => {
    setSelectedStatuses(prev =>
      prev.includes(status) ? prev.filter(s => s !== status) : [...prev, status]
    )
    setCurrentPage(1)
  }

  const resetAllFilters = () => {
    setSearchQuery('')
    setSelectedCategories([])
    setSelectedExperience([])
    setSelectedFresherCategories([])
    setSelectedRemote([])
    setSelectedStatuses([])
    setSelectedType('all')
    setOnlyIndiaEligible(false)
    setOnlyWorldwideRemote(false)
    setOnly2026OrFresher(false)
    setOnly2026Graduates(false)
    setOnlyFreshers(false)
    setOnly0To2Yoe(false)
    setOnlyInternships(false)
    setOnlyUnspecified(false)
    setOnlyTargetCriteria(false)
    setOnlyJavaSpringBoot(false)
    setOnlyExactJobPages(false)
    setProvenanceFilter('all')
    setCurrentPage(1)
  }

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCategories.length > 0 ||
    selectedExperience.length > 0 ||
    selectedFresherCategories.length > 0 ||
    selectedRemote.length > 0 ||
    selectedStatuses.length > 0 ||
    selectedType !== 'all' ||
    onlyIndiaEligible ||
    onlyWorldwideRemote ||
    only2026OrFresher ||
    only2026Graduates ||
    onlyFreshers ||
    only0To2Yoe ||
    onlyInternships ||
    onlyUnspecified ||
    onlyJavaSpringBoot ||
    onlyTargetCriteria ||
    onlyExactJobPages ||
    provenanceFilter !== 'all'

  // Filter pipeline
  const { filteredJobs, confirmedFresher, eligibleInternships } = useMemo(() => {
    let confirmedFresher = 0
    let eligibleInternships = 0
    const filteredJobs = jobs.filter(job => {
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
      if (selectedExperience.length > 0 && !selectedExperience.some(level =>
        level === 'fresher_0_yoe' ? isFresherEligible(job) : level === job.experienceLevel
      )) {
        return false
      }

      // Fresher category filter
      if (selectedFresherCategories.length > 0) {
        const cat = job.fresherCategory || classifyJobFresherCategory(job)
        if (!selectedFresherCategories.some(selected => {
          if (selected === 'confirmed_fresher_new_grad') return isFresherEligible(job)
          if (selected === 'eligible_internship') return isInternshipEligible(job)
          return selected === cat
        })) {
          return false
        }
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
        if (!isIndiaEligible(job)) return false
      }

      // Worldwide remote confirmed open to India
      if (onlyWorldwideRemote && (job.remoteEligibility !== 'open_worldwide' || !isIndiaEligible(job))) {
        return false
      }

      // 2026 or Fresher shortcut: Strictly Confirmed fresher/new-grad
      if (only2026OrFresher) {
        if (job.verificationStatus === 'Closed') return false
        if (job.isExperienceUnspecified) return false
        if (job.fresherCategory === 'experience_not_specified') return false
        if (job.fresherCategory === 'not_fresher_eligible') return false
        if (job.fresherCategory === 'confirmed_0_to_2_yoe') return false
        if (job.experienceLevel === 'experienced_3_plus_yoe') return false
        if (job.eligibility?.maxExperienceYearsRequired !== undefined && job.eligibility.maxExperienceYearsRequired > 0 && !job.eligibility.acceptsFreshers) return false
        const isConfirmedFresher =
          job.fresherCategory === 'confirmed_fresher_new_grad' ||
          job.experienceLevel === '2026_graduate' ||
          job.experienceLevel === 'fresher_0_yoe'
        if (!isConfirmedFresher) return false
      }

      // Discrete 2026 Graduates filter
      if (only2026Graduates && !is2026GradEligible(job)) {
        return false
      }

      // Discrete 0-2 YOE filter
      if (only0To2Yoe && !is0To2YoeEligible(job)) {
        return false
      }

      // Discrete Unspecified Experience filter
      if (onlyUnspecified && !isUnspecifiedExpEligible(job)) {
        return false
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

      // Java / Spring Boot quick filter (matched by category, title, or tags)
      if (onlyJavaSpringBoot) {
        const isJava =
          job.category === 'java_backend' ||
          job.tags.some(t => /java|spring/i.test(t)) ||
          /(?:java|spring\s*boot)/i.test(job.title)
        if (!isJava) return false
      }

      // Count the full intersection before sorting or slicing a page. Each
      // shortcut includes all other active filters, including the other shortcut.
      const fresher = isFresherEligible(job)
      const internship = isInternshipEligible(job)
      if (onlyFreshers && !fresher) return false
      if (onlyInternships && !internship) return false
      if (fresher) confirmedFresher++
      if (internship) eligibleInternships++

      // Optional early-career filter. Off by default so Discover shows all
      // relevant software jobs regardless of experience or graduation year.
      if (onlyTargetCriteria) {
        if (selectedStatuses.length === 0) {
          // Default unconstrained view: strictly enforce unified target eligibility predicate
          if (selectedExperience.length === 0 && selectedFresherCategories.length === 0 && !only2026Graduates && !onlyFreshers && !only0To2Yoe && !onlyInternships && !onlyUnspecified) {
            if (!isTargetEligibleRole(job)) return false
          } else {
            // User clicked specific experience or category chip; exclude closed
            if (job.verificationStatus === 'Closed') return false
          }
        }
      }

      return true
    }).sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.firstDiscoveredAt).getTime() - new Date(a.firstDiscoveredAt).getTime()
      }
      return a.employer.localeCompare(b.employer)
    })
    return { filteredJobs, confirmedFresher, eligibleInternships }
  }, [
    jobs,
    searchQuery,
    selectedCategories,
    selectedExperience,
    selectedFresherCategories,
    selectedRemote,
    selectedStatuses,
    selectedType,
    onlyIndiaEligible,
    onlyWorldwideRemote,
    only2026OrFresher,
    only2026Graduates,
    onlyFreshers,
    only0To2Yoe,
    onlyInternships,
    onlyUnspecified,
    onlyTargetCriteria,
    onlyJavaSpringBoot,
    onlyExactJobPages,
    provenanceFilter,
    sortBy,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE))
  const currentPage = Math.min(requestedPage, totalPages)
  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredJobs.slice(start, start + PAGE_SIZE)
  }, [filteredJobs, currentPage])

  const catalogMessage = catalogState === 'failed'
    ? 'Could not load the published job catalog.'
    : catalogState === 'empty'
      ? 'The published job catalog currently has no available records.'
      : 'Loading the published job catalog…'
  const catalogNotice = catalogState !== 'loaded' && (
    <div className="demo-banner catalog-notice">
      <div role={catalogState === 'failed' ? 'alert' : 'status'}>
        <strong>{catalogMessage}</strong>
        {jobs.length > 0 && <p>Jobs already stored in this browser are shown below.</p>}
      </div>
      {catalogState === 'failed' && onRetryCatalog && (
        <button type="button" className="btn-secondary" onClick={onRetryCatalog}>Retry catalog loading</button>
      )}
    </div>
  )

  if (catalogNotice && jobs.length === 0) {
    return <div className="view-content-area">{catalogNotice}</div>
  }

  return (
    <div className="view-content-area">
      {catalogNotice}
      <section className="index-search-hero" aria-labelledby="index-search-title">
        <div className="index-search-copy">
          <p className="index-eyebrow">THE REQUISITION INDEX</p>
          <h1 id="index-search-title">Find your next opportunity.</h1>
          <p>Search verified software roles by title, employer, location, or skill.</p>
        </div>
        <label className="index-search-label" htmlFor="job-search-input">Search opportunities</label>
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
      </section>
      {/* URL Audit & Integrity Banner */}
      <div className="demo-banner">
        <div className="demo-banner-left">
          <AlertCircle size={16} />
          <span>
            {onlyTargetCriteria ? (
              <>
                <strong>Early-career jobs only:</strong> Showing {filteredJobs.length} software opportunities that match the early-career filter (0–2 YOE, 2026 graduates, SWE internships, and experience-not-specified roles). Senior and manual-review roles are hidden while this filter is on.
              </>
            ) : (
              <>
                <strong>All software jobs:</strong> Showing {filteredJobs.length} software engineering records across all experience levels, graduation years, and seniority. Experience is a filter, not a default exclusion.
              </>
            )}
          </span>
        </div>
        <span className="font-mono" style={{ fontSize: '11px', opacity: 0.8 }}>
          {filteredJobs.length} of {jobs.length} roles shown
        </span>
      </div>

      {/* Opportunity metrics: secondary to search and results */}
      <div
        className="discovery-metrics-bar"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '8px',
          marginBottom: '16px',
        }}
      >
        {/* 1. All Active SWE */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.length === 0 && !only2026Graduates && !onlyFreshers && !only0To2Yoe && !onlyInternships && !onlyUnspecified && !onlyIndiaEligible && !onlyWorldwideRemote ? 'stat-card-active' : ''}`}
          onClick={() => {
            setSelectedFresherCategories([])
            setOnly2026Graduates(false)
            setOnlyFreshers(false)
            setOnly0To2Yoe(false)
            setOnlyInternships(false)
            setOnlyUnspecified(false)
            setOnlyIndiaEligible(false)
            setOnlyWorldwideRemote(false)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: 'var(--bg-card)',
            border: selectedFresherCategories.length === 0 && !only2026Graduates && !onlyFreshers && !only0To2Yoe && !onlyInternships && !onlyUnspecified && !onlyIndiaEligible && !onlyWorldwideRemote ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>All Active SWE</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>{metrics.totalActiveSWE}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Verified open roles</div>
        </button>

        {/* 2. 2026 Batch Eligible */}
        <button
          type="button"
          className={`stat-card ${only2026Graduates ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnly2026Graduates(!only2026Graduates)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: only2026Graduates ? 'rgba(56, 189, 248, 0.18)' : 'var(--bg-card)',
            border: only2026Graduates ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 600 }}>🎓 2026 Batch Eligible</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '2px' }}>{metrics.graduates2026}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Class of 2026 / Campus</div>
        </button>

        {/* 3. Confirmed Fresher / New Grad */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('confirmed_fresher_new_grad') || onlyFreshers ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyFreshers(!onlyFreshers)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('confirmed_fresher_new_grad') || onlyFreshers ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('confirmed_fresher_new_grad') || onlyFreshers ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 600 }}>Confirmed fresher (0 YOE)</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '2px' }}>{confirmedFresher}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>0 YOE / GET / Degree Holders</div>
        </button>

        {/* 4. Early-career — 0–2 YOE */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('confirmed_0_to_2_yoe') || only0To2Yoe ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnly0To2Yoe(!only0To2Yoe)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('confirmed_0_to_2_yoe') || only0To2Yoe ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('confirmed_0_to_2_yoe') || only0To2Yoe ? '1px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-emerald)', textTransform: 'uppercase', fontWeight: 600 }}>Early-career (0–2 YOE)</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-emerald)', marginTop: '2px' }}>{metrics.confirmed0to2}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>0–2 YOE / SDE I / Associate</div>
        </button>

        {/* 5. Internship — enrollment required */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('eligible_internship') || onlyInternships ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyInternships(!onlyInternships)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('eligible_internship') || onlyInternships ? 'rgba(192, 132, 252, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('eligible_internship') || onlyInternships ? '1px solid #c084fc' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: '#c084fc', textTransform: 'uppercase', fontWeight: 600 }}>SWE Internships</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#c084fc', marginTop: '2px' }}>{eligibleInternships}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Enrolled student status</div>
        </button>

        {/* 6. Experience not specified */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('experience_not_specified') || onlyUnspecified ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyUnspecified(!onlyUnspecified)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('experience_not_specified') || onlyUnspecified ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('experience_not_specified') || onlyUnspecified ? '1px solid var(--accent-amber)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-amber)', textTransform: 'uppercase', fontWeight: 600 }}>Experience not specified</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-amber)', marginTop: '2px' }}>{metrics.unspecifiedExp}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Omitted / Unspecified</div>
        </button>

        {/* 7. Jobs Open in India */}
        <button
          type="button"
          className={`stat-card ${onlyIndiaEligible ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyIndiaEligible(!onlyIndiaEligible)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: onlyIndiaEligible ? 'rgba(52, 211, 153, 0.12)' : 'var(--bg-card)',
            border: onlyIndiaEligible ? '1px solid #34d399' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: '#34d399', textTransform: 'uppercase', fontWeight: 600 }}>🇮🇳 Open in India</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#34d399', marginTop: '2px' }}>{metrics.indiaExplicit}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>On-Site, Hybrid, Remote</div>
        </button>

        {/* 8. Worldwide Remote Open to India */}
        <button
          type="button"
          className={`stat-card ${onlyWorldwideRemote ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyWorldwideRemote(!onlyWorldwideRemote)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: onlyWorldwideRemote ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-card)',
            border: onlyWorldwideRemote ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 600 }}>🌐 Worldwide Remote</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '2px' }}>{metrics.worldwideRemoteIndia}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Confirmed open to India</div>
        </button>
      </div>

      {/* 7 Core Pipeline & Eligibility Metrics Bar */}
      <div
        className="discovery-metrics-bar"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '8px',
          marginBottom: '16px',
        }}
      >
        {/* 1. All Active SWE */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.length === 0 && !only2026Graduates && !onlyFreshers && !only0To2Yoe && !onlyInternships && !onlyUnspecified && !onlyIndiaEligible && !onlyWorldwideRemote ? 'stat-card-active' : ''}`}
          onClick={() => {
            setSelectedFresherCategories([])
            setOnly2026Graduates(false)
            setOnlyFreshers(false)
            setOnly0To2Yoe(false)
            setOnlyInternships(false)
            setOnlyUnspecified(false)
            setOnlyIndiaEligible(false)
            setOnlyWorldwideRemote(false)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: 'var(--bg-card)',
            border: selectedFresherCategories.length === 0 && !only2026Graduates && !onlyFreshers && !only0To2Yoe && !onlyInternships && !onlyUnspecified && !onlyIndiaEligible && !onlyWorldwideRemote ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>All Active SWE</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>{metrics.totalActiveSWE}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Verified open roles</div>
        </button>

        {/* 2. 2026 Batch Eligible */}
        <button
          type="button"
          className={`stat-card ${only2026Graduates ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnly2026Graduates(!only2026Graduates)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: only2026Graduates ? 'rgba(56, 189, 248, 0.18)' : 'var(--bg-card)',
            border: only2026Graduates ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 600 }}>🎓 2026 Batch Eligible</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '2px' }}>{metrics.graduates2026}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Class of 2026 / Campus</div>
        </button>

        {/* 3. Confirmed Fresher / New Grad */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('confirmed_fresher_new_grad') || onlyFreshers ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyFreshers(!onlyFreshers)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('confirmed_fresher_new_grad') || onlyFreshers ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('confirmed_fresher_new_grad') || onlyFreshers ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 600 }}>Confirmed fresher (0 YOE)</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '2px' }}>{confirmedFresher}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>0 YOE / GET / Degree Holders</div>
        </button>

        {/* 4. Early-career — 0–2 YOE */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('confirmed_0_to_2_yoe') || only0To2Yoe ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnly0To2Yoe(!only0To2Yoe)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('confirmed_0_to_2_yoe') || only0To2Yoe ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('confirmed_0_to_2_yoe') || only0To2Yoe ? '1px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-emerald)', textTransform: 'uppercase', fontWeight: 600 }}>Early-career (0–2 YOE)</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-emerald)', marginTop: '2px' }}>{metrics.confirmed0to2}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>0–2 YOE / SDE I / Associate</div>
        </button>

        {/* 5. Internship — enrollment required */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('eligible_internship') || onlyInternships ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyInternships(!onlyInternships)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('eligible_internship') || onlyInternships ? 'rgba(192, 132, 252, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('eligible_internship') || onlyInternships ? '1px solid #c084fc' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: '#c084fc', textTransform: 'uppercase', fontWeight: 600 }}>SWE Internships</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#c084fc', marginTop: '2px' }}>{eligibleInternships}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Enrolled student status</div>
        </button>

        {/* 6. Experience not specified */}
        <button
          type="button"
          className={`stat-card ${selectedFresherCategories.includes('experience_not_specified') || onlyUnspecified ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyUnspecified(!onlyUnspecified)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: selectedFresherCategories.includes('experience_not_specified') || onlyUnspecified ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-card)',
            border: selectedFresherCategories.includes('experience_not_specified') || onlyUnspecified ? '1px solid var(--accent-amber)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-amber)', textTransform: 'uppercase', fontWeight: 600 }}>Experience not specified</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-amber)', marginTop: '2px' }}>{metrics.unspecifiedExp}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Omitted / Unspecified</div>
        </button>

        {/* 7. Jobs Open in India */}
        <button
          type="button"
          className={`stat-card ${onlyIndiaEligible ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyIndiaEligible(!onlyIndiaEligible)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: onlyIndiaEligible ? 'rgba(52, 211, 153, 0.12)' : 'var(--bg-card)',
            border: onlyIndiaEligible ? '1px solid #34d399' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: '#34d399', textTransform: 'uppercase', fontWeight: 600 }}>🇮🇳 Open in India</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#34d399', marginTop: '2px' }}>{metrics.indiaExplicit}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>On-Site, Hybrid, Remote</div>
        </button>

        {/* 8. Worldwide Remote Open to India */}
        <button
          type="button"
          className={`stat-card ${onlyWorldwideRemote ? 'stat-card-active' : ''}`}
          onClick={() => {
            setOnlyWorldwideRemote(!onlyWorldwideRemote)
            setCurrentPage(1)
          }}
          style={{
            cursor: 'pointer',
            padding: '10px 12px',
            background: onlyWorldwideRemote ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-card)',
            border: onlyWorldwideRemote ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
            borderRadius: '8px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10.5px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 600 }}>🌐 Worldwide Remote</div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '2px' }}>{metrics.worldwideRemoteIndia}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Confirmed open to India</div>
        </button>
      </div>

      {/* Filter and Search Panel */}
      <section className="filter-panel index-filter-panel" aria-label="Filter opportunities">
        {/* CSE Candidate Quick Match Filters */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '10px 14px', background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.15)', borderRadius: '8px' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Quick Match:
          </span>
          <button
            type="button"
            className={`filter-pill-btn ${onlyTargetCriteria ? 'active' : ''}`}
            onClick={() => {
              setOnlyTargetCriteria(!onlyTargetCriteria)
              setCurrentPage(1)
            }}
            style={{
              fontWeight: 700,
              background: onlyTargetCriteria ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
              borderColor: onlyTargetCriteria ? '#10b981' : 'var(--border-subtle)',
              color: onlyTargetCriteria ? '#10b981' : 'var(--text-secondary)',
            }}
            title="Optional filter. Shows only early-career software jobs: 0–2 YOE, 2026 graduates, internships, and experience-not-specified roles."
            data-testid="filter-early-career-only"
          >
            Early-career jobs only
          </button>
          <button
            type="button"
            data-testid="filter-2026-graduates"
            className={`filter-pill-btn ${only2026Graduates ? 'active' : ''}`}
            onClick={() => {
              setOnly2026Graduates(!only2026Graduates)
              setCurrentPage(1)
            }}
            style={{
              fontWeight: 600,
              color: only2026Graduates ? 'var(--accent-cyan)' : undefined,
              borderColor: only2026Graduates ? 'var(--accent-cyan)' : undefined,
            }}
          >
            🎓 2026 Graduates ({metrics.graduates2026})
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${onlyFreshers ? 'active' : ''}`}
            onClick={() => {
              setOnlyFreshers(!onlyFreshers)
              setCurrentPage(1)
            }}
          >
            🐣 Freshers (0 YOE) ({confirmedFresher})
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${only0To2Yoe ? 'active' : ''}`}
            onClick={() => {
              setOnly0To2Yoe(!only0To2Yoe)
              setCurrentPage(1)
            }}
          >
            💼 0–2 YOE ({metrics.confirmed0to2})
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${onlyInternships ? 'active' : ''}`}
            onClick={() => {
              setOnlyInternships(!onlyInternships)
              setCurrentPage(1)
            }}
          >
            🎒 Internships ({eligibleInternships})
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${onlyUnspecified ? 'active' : ''}`}
            onClick={() => {
              setOnlyUnspecified(!onlyUnspecified)
              setCurrentPage(1)
            }}
          >
            ❓ Exp. Unspecified ({metrics.unspecifiedExp})
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${onlyJavaSpringBoot ? 'active' : ''}`}
            onClick={() => setOnlyJavaSpringBoot(!onlyJavaSpringBoot)}
          >
            ☕ Java & Spring Boot
          </button>
          <button
            type="button"
            className={`filter-pill-btn ${onlyIndiaEligible ? 'active' : ''}`}
            onClick={() => setOnlyIndiaEligible(!onlyIndiaEligible)}
          >
            🇮🇳 India & Remote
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
            className={`filter-pill-btn ${selectedType === 'full_time' ? 'active' : ''}`}
            onClick={() => setSelectedType(prev => (prev === 'full_time' ? 'all' : 'full_time'))}
          >
            🏢 Full-Time Roles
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

        {/* Fresher Eligibility Classification (5 Non-Overlapping Categories) */}
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
            Fresher Eligibility Classification (5 Non-Overlapping Categories)
          </div>
          <div className="filter-tags-row">
            {FRESHER_CATEGORY_OPTIONS.map(cat => {
              const active = selectedFresherCategories.includes(cat.id)
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-pill-btn ${active ? 'active' : ''}`}
                  onClick={() => toggleFresherCategory(cat.id)}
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

            <button
              className={`filter-pill-btn ${selectedStatuses.includes('Verified') ? 'active' : ''}`}
              onClick={() => toggleStatus('Verified')}
              title="Filter to confirmed active listings"
            >
              ✅ Active Verified
            </button>

            {closedCount > 0 && (
              <button
                className={`filter-pill-btn ${selectedStatuses.includes('Closed') ? 'active' : ''}`}
                onClick={() => toggleStatus('Closed')}
                title="View inactive / delisted history"
                style={selectedStatuses.includes('Closed') ? { background: 'rgba(239, 68, 68, 0.2)', borderColor: 'var(--accent-rose)', color: 'var(--accent-rose)' } : {}}
              >
                🔒 Inactive / Closed ({closedCount})
              </button>
            )}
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
      </section>

      {/* Result Count and Active Indicators */}
      <div className="index-results-heading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
            {catalogState === 'loaded' ? 'No jobs match your current filters' : 'No locally stored jobs match your current filters'}
          </h3>
          {catalogState === 'loaded' && (
            <>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '440px' }}>
                The catalog loaded successfully. Clear filters to see more jobs.
              </p>
              <button type="button" className="btn-secondary" onClick={resetAllFilters} style={{ marginTop: '8px' }}>
                <RotateCcw size={14} />
                <span>Clear All Active Filters</span>
              </button>
            </>
          )}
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
                  onClick={() => setCurrentPage(currentPage - 1)}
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
                  onClick={() => setCurrentPage(currentPage + 1)}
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
