export type ScanOutcome = 'success' | 'partial_failure' | 'failed'

export interface ScanHistoryEntry {
  id: string
  sourceId: string
  sourceName: string
  startedAt: string
  completedAt: string
  durationMs: number
  outcome: ScanOutcome
  totalFetched: number
  newJobsDiscovered: number
  existingJobsUpdated: number
  jobsMarkedClosed: number
  unverifiedCount: number
  errorDetails?: string
  isManualTrigger: boolean
}
