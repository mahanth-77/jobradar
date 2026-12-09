import type { JobListing } from '../../types/job'

function officialUrl(value: string): URL | undefined {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port) return url
  } catch {
    // Keep unrecognized URLs as exact evidence.
  }
}

function workdayRequisition(url: URL): string {
  const path = url.pathname.replace(/\/$/, '')
  // Workday requisition suffixes in the captured feed. Keep numeric variant suffixes intact.
  const token = /_((?:R|JR|JREQ)-?\d+(?:-\d+)*|\d{5,}(?:-\d+)*)$/i.exec(path)?.[1]
  return token ? token.toUpperCase() : `path:${path}`
}

export function workdayJobIdentity(sourceId: string, publicJobUrl: string) {
  const url = officialUrl(publicJobUrl)
  if (!url?.hostname.endsWith('.myworkdayjobs.com')) return undefined
  const sourceJobId = workdayRequisition(url)
  return { id: `job-workday-${encodeURIComponent(sourceId)}:${encodeURIComponent(sourceJobId)}`, sourceJobId }
}

function requisitionEvidence(job: JobListing): string {
  const url = officialUrl(job.originalSourceUrl)
  if (!url) return job.originalSourceUrl
  const host = url.hostname
  if (host === 'careers.tieto.com' && job.sourceId === 'directory-structured-comp-tietoevry') {
    const vacancy = /-jid-(\d+)\/?$/.exec(url.pathname)?.[1]
    if (vacancy === job.sourceJobId) return `tieto/${vacancy}`
  }
  if (host.endsWith('.myworkdayjobs.com')) {
    const board = url.pathname.split('/job/')[0]
    return `${host}${board}:${workdayRequisition(url)}`
  }

  const parts = url.pathname.replace(/\/$/, '').slice(1).split('/')
  const [board, posting, greenhouseId] = parts
  const id = job.sourceJobId
  const directoryAts = job.sourceId.startsWith('directory-ats-')
  if (parts.length === 2 || directoryAts && parts.length === 3 &&
      ((host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') && greenhouseId === 'apply' ||
        host === 'jobs.ashbyhq.com' && greenhouseId === 'application')) {
    if ((host === 'jobs.smartrecruiters.com' || directoryAts && host === 'www.smartrecruiters.com') && /^\d+$/.test(id) &&
      (posting === id || posting.startsWith(`${id}-`))) {
      return `jobs.smartrecruiters.com/${board.toLowerCase()}/${id}`
    }
    if (host === 'jobs.ashbyhq.com' && posting.toLowerCase() === id.toLowerCase()) {
      return `${host}/${board.toLowerCase()}/${id.toLowerCase()}`
    }
    if ((host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') && posting === id) {
      return `${host}/${board}/${id}`
    }
  }
  if (parts.length === 3 && (host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io') &&
    posting === 'jobs' && greenhouseId === id && /^\d+$/.test(id)) {
    return `greenhouse/${board}/${id}`
  }
  return job.originalSourceUrl
}

function sourceKey(job: JobListing): string {
  return JSON.stringify([job.sourceId, job.sourceJobId])
}

export function sameJobRequisition(a: JobListing, b: JobListing): boolean {
  return sourceKey(a) === sourceKey(b) && requisitionEvidence(a) === requisitionEvidence(b)
}

function preferJob(candidate: JobListing, current: JobListing): boolean {
  for (const field of ['lastCheckedAt', 'lastChangedAt'] as const) {
    const difference = (Date.parse(candidate[field]) || 0) - (Date.parse(current[field]) || 0)
    if (difference) return difference > 0
  }
  if (candidate.verificationStatus !== current.verificationStatus) {
    if (candidate.verificationStatus === 'Verified') return true
    if (current.verificationStatus === 'Verified') return false
  }
  return JSON.stringify(candidate) < JSON.stringify(current)
}

export function reconcileJobIdentities(jobs: JobListing[]): JobListing[] {
  const proven = new Map<string, JobListing>()
  for (const row of jobs) {
    const identity = workdayJobIdentity(row.sourceId, row.originalSourceUrl)
    const job = identity ? { ...row, ...identity } : row
    // An ID alone cannot prove equivalence. Keep distinct evidence separately.
    const key = JSON.stringify([sourceKey(job), requisitionEvidence(job)])
    const current = proven.get(key)
    if (!current || preferJob(job, current)) proven.set(key, job)
  }
  return Array.from(proven.values())
}

export function auditJobIdentities(jobs: JobListing[]) {
  const ids = new Map<string, { count: number; appearances: Set<string>; evidence: Set<string> }>()
  const sourceKeys = new Map<string, number>()
  for (const job of jobs) {
    const key = sourceKey(job)
    const group = ids.get(job.id) ?? { count: 0, appearances: new Set<string>(), evidence: new Set<string>() }
    group.count++
    group.appearances.add(JSON.stringify([job.title, job.originalSourceUrl]))
    group.evidence.add(JSON.stringify([key, requisitionEvidence(job)]))
    ids.set(job.id, group)
    sourceKeys.set(key, (sourceKeys.get(key) ?? 0) + 1)
  }
  const groups = Array.from(ids.values())
  return {
    rows: jobs.length,
    distinctIds: ids.size,
    repeatedIdGroups: groups.filter(group => group.count > 1).length,
    extraRows: jobs.length - ids.size,
    differingTitleOrUrlGroups: groups.filter(group => group.appearances.size > 1).length,
    conflictingIdGroups: groups.filter(group => group.evidence.size > 1).length,
    repeatedSourceKeyGroups: Array.from(sourceKeys.values()).filter(count => count > 1).length,
  }
}
