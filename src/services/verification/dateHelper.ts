import type { JobListing } from '../../types/job'

export interface JobPostingDateInfo {
  postingDate: string | null
  ageDays: number | null
  source: 'ats_released_date' | 'ats_created_at' | 'unknown'
  displayLabel: string
  isKnown: boolean
}

/**
 * Extracts the honest original posting date from official source ATS metadata.
 * Rule: Never fabricate or invent posting dates. If the source ATS (e.g. public Ashby or Greenhouse boards)
 * does not provide an explicit creation or release timestamp, return isKnown: false with an honest label.
 */
export function getJobPostingDateInfo(job: Partial<JobListing>): JobPostingDateInfo {
  const meta = (job.rawMetadata || {}) as Record<string, unknown>
  const now = Date.now()

  // 0. Explicit originalPostingDate on job model
  if (job.originalPostingDate && typeof job.originalPostingDate === 'string') {
    const d = new Date(job.originalPostingDate)
    if (!isNaN(d.getTime())) {
      const diffMs = now - d.getTime()
      const ageDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
      return {
        postingDate: d.toLocaleDateString(),
        ageDays,
        source: 'ats_released_date',
        displayLabel: ageDays === 0 ? 'Posted today' : `Posted ${ageDays}d ago`,
        isKnown: true,
      }
    }
  }

  // 1. SmartRecruiters releasedDate
  if (meta.releasedDate && typeof meta.releasedDate === 'string') {
    const d = new Date(meta.releasedDate)
    if (!isNaN(d.getTime())) {
      const diffMs = now - d.getTime()
      const ageDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
      return {
        postingDate: d.toLocaleDateString(),
        ageDays,
        source: 'ats_released_date',
        displayLabel: ageDays === 0 ? 'Posted today' : `Posted ${ageDays}d ago`,
        isKnown: true,
      }
    }
  }

  // 2. Lever or Ashby createdAt timestamp
  if (meta.createdAt) {
    let d: Date
    if (typeof meta.createdAt === 'number') {
      d = new Date(meta.createdAt)
    } else {
      d = new Date(meta.createdAt as string)
    }
    if (!isNaN(d.getTime())) {
      const diffMs = now - d.getTime()
      const ageDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
      return {
        postingDate: d.toLocaleDateString(),
        ageDays,
        source: 'ats_created_at',
        displayLabel: ageDays === 0 ? 'Posted today' : `Posted ${ageDays}d ago`,
        isKnown: true,
      }
    }
  }

  // Source omitted creation timestamp
  return {
    postingDate: null,
    ageDays: null,
    source: 'unknown',
    displayLabel: 'Posting date: Not disclosed by source',
    isKnown: false,
  }
}
