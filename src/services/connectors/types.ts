import type { JobListing } from '../../types/job'
import type { JobSource } from '../../types/source'
import type { ScanHistoryEntry } from '../../types/scan'

export interface RawJobPayload {
  sourceJobId: string
  title: string
  company: string
  rawDescription: string
  locationRaw: string
  url: string
  applicationUrl?: string
  postedAtRaw?: string
  rawMetadata?: Record<string, unknown>
}

export interface ConnectorScanResult {
  sourceId: string
  itemsProcessed: number
  validListings: Partial<JobListing>[]
  errors: string[]
  durationMs: number
  /** True when a safety cap stopped retrieval before the provider confirmed completeness. */
  retrievalIncomplete?: boolean
  /**
   * Required for absence-based closure and source verification. Names the listing namespace
   * covered by a fresh, complete board response, which may differ from the connector ID.
   */
  freshListingSourceId?: string
}

/**
 * Adapter interface for job sources.
 * Any new source (Greenhouse API, Lever, Adzuna, direct career page feed)
 * must implement this contract so the application logic is decoupled.
 */
export interface IJobSourceConnector {
  readonly sourceInfo: JobSource
  
  /**
   * Health check to test connectivity and rate limits
   */
  checkHealth(): Promise<{ healthy: boolean; message: string }>
  
  /**
   * Discovers and parses listings incrementally
   */
  fetchListings(since?: Date, signal?: AbortSignal): Promise<ConnectorScanResult>
  
  /**
   * Validates if a previously discovered job is still open
   */
  verifyListing(sourceJobId: string, originalUrl: string): Promise<{
    isOpen: boolean
    evidence?: string
  }>
}

export interface IDiscoveryEngine {
  runScheduledSync(sourceIds?: string[]): Promise<ScanHistoryEntry[]>
  triggerManualSync(sourceId: string): Promise<ScanHistoryEntry>
}
