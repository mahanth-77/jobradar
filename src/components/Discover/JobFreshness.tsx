import type { JobListing } from '../../types/job'
import { getJobPostingDateInfo } from '../../services/verification/dateHelper'

function timestamp(value: unknown) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return undefined
  return new Date(value).toLocaleString()
}

export function JobFreshness({ job }: { job: JobListing }) {
  const discovery = job.discoveryRecorded && timestamp(job.firstDiscoveredAt)
  const verification = timestamp(job.lastVerifiedAt)
  const posting = getJobPostingDateInfo(job)
  const lastPublished = timestamp(job.rawMetadata?.publishedAt)
  return (
    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
      <div>First discovered by JobRadar: {discovery || 'Unknown'}</div>
      <div>{posting.isKnown ? `Original posting date: ${posting.postingDate}` : 'Original posting date not disclosed by source'}</div>
      {lastPublished && <div>Last published by employer: {lastPublished}</div>}
      <div>{verification ? `Last verified against employer source: ${verification}` : 'Verification history unavailable'}</div>
    </div>
  )
}
