import { object } from '../atsVerification/adapters'

const DAY = 86_400_000
interface Hint {
  rank: number
  deferUntil: number
  observedAt: string
  status: string
}

export function directoryHints(reports: unknown[], now: number) {
  const hints = new Map<string, Hint>()
  for (const input of reports) {
    const report = object(input)
    const rows = report.directoryExtraction ?? report.results
    if (!Array.isArray(rows)) continue
    for (const raw of rows) {
      const row = object(raw)
      const observedAt = row.lastAttemptedAt ?? report.auditedAt ?? report.verifiedAt ?? report.generatedAt ?? report.timestamp
      if (typeof row.id !== 'string' || typeof observedAt !== 'string') continue
      const time = Date.parse(observedAt)
      if (!Number.isFinite(time) || time > now) continue
      const status = row.state ?? row.classification ?? row.status
      if (typeof status !== 'string' || status === 'not_checked') continue
      const delay = row.lastAttemptRestricted === true || ['BLOCKED', 'BLOCKED_OR_RESTRICTED', 'blocked'].includes(status) ? 3 * DAY
        : ['UNAVAILABLE', 'ENDPOINT_UNAVAILABLE', 'temporarily_unavailable'].includes(status) ? DAY : 0
      const rank = ['LISTINGS_VERIFIED', 'PAGINATION_VERIFIED', 'complete_with_listings'].includes(status) ? 3
        : ['PROVIDER_DETECTED', 'ENDPOINT_ACCESSIBLE', 'EXISTING_ATS_SUPPORTED', 'NEW_ATS_CANDIDATE', 'STATIC_HTML_CANDIDATE',
          'PUBLIC_JSON_FEED_CANDIDATE', 'partial'].includes(status) ? 2 : 0
      const previous = hints.get(row.id)
      if (previous && Date.parse(previous.observedAt) > time) continue
      hints.set(row.id, { rank: Math.max(rank, previous?.rank ?? 0), deferUntil: time + delay, observedAt,
        status: delay === 3 * DAY ? 'blocked' : 'temporarily_unavailable' })
    }
  }
  return hints
}
