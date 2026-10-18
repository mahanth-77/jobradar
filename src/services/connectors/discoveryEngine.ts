import type { ScanHistoryEntry, ScanOutcome } from '../../types/scan'
import type { JobSource } from '../../types/source'
import type { IJobSourceConnector } from './types'
import { GreenhouseJobBoardConnector } from './greenhouseConnector'
import { LeverJobBoardConnector } from './leverConnector'
import { jobRepository } from '../storage/jobRepository'

export interface DiscoverySyncReport {
  timestamp: string
  totalSourcesChecked: number
  totalItemsFetched: number
  validJobsIngested: number
  newJobsAdded: number
  existingJobsUpdated: number
  jobsMarkedClosed: number
  errors: string[]
  outcome: ScanOutcome
  scans: ScanHistoryEntry[]
}

export class DiscoveryEngine {
  private connectors: Map<string, IJobSourceConnector> = new Map()

  constructor() {
    this.registerDefaultConnectors()
  }

  private registerDefaultConnectors() {
    // 1. Official Canonical Greenhouse Job Board
    const canonicalSource: JobSource = {
      id: 'src-greenhouse-canonical',
      name: 'Canonical Greenhouse Official API',
      type: 'official_api',
      baseUrl: 'https://job-boards.greenhouse.io/canonical',
      documentationUrl: 'https://developers.greenhouse.io/job-board.html',
      status: 'healthy',
      lastSyncAt: null,
      syncCadenceHours: 12,
      activeListingsCount: 0,
      totalDiscoveredCount: 0,
      failureCountConsecutive: 0,
      notes: 'Monitors Canonical open-source, Linux, and cloud software engineering opportunities.',
      isPermitted: true,
      requiresAuth: false,
    }

    // 2. Official GitLab Greenhouse Job Board
    const gitlabSource: JobSource = {
      id: 'src-greenhouse-gitlab',
      name: 'GitLab Greenhouse Official API',
      type: 'official_api',
      baseUrl: 'https://job-boards.greenhouse.io/gitlab',
      documentationUrl: 'https://developers.greenhouse.io/job-board.html',
      status: 'healthy',
      lastSyncAt: null,
      syncCadenceHours: 12,
      activeListingsCount: 0,
      totalDiscoveredCount: 0,
      failureCountConsecutive: 0,
      notes: 'Monitors GitLab worldwide remote backend, frontend, devops, and infrastructure opportunities.',
      isPermitted: true,
      requiresAuth: false,
    }

    // 3. Official Spotify Lever Job Board
    const spotifySource: JobSource = {
      id: 'src-lever-spotify',
      name: 'Spotify Lever Official API',
      type: 'official_api',
      baseUrl: 'https://jobs.lever.co/spotify',
      documentationUrl: 'https://hire.lever.co/developer/documentation',
      status: 'healthy',
      lastSyncAt: null,
      syncCadenceHours: 12,
      activeListingsCount: 0,
      totalDiscoveredCount: 0,
      failureCountConsecutive: 0,
      notes: 'Monitors Spotify engineering, data platform, security, and infrastructure roles via official Lever JSON API.',
      isPermitted: true,
      requiresAuth: false,
    }

    this.connectors.set(
      canonicalSource.id,
      new GreenhouseJobBoardConnector(canonicalSource, 'canonical')
    )
    this.connectors.set(
      gitlabSource.id,
      new GreenhouseJobBoardConnector(gitlabSource, 'gitlab')
    )
    this.connectors.set(
      spotifySource.id,
      new LeverJobBoardConnector(spotifySource, 'spotify', 'Spotify')
    )
  }

  /**
   * Registers or replaces a connector instance (useful for testing with custom fetch)
   */
  registerConnector(id: string, connector: IJobSourceConnector) {
    this.connectors.set(id, connector)
  }

  /**
   * Clears registered connectors (useful for isolating unit tests)
   */
  clearConnectors() {
    this.connectors.clear()
  }

  /**
   * Returns list of registered connector IDs
   */
  getRegisteredSourceIds(): string[] {
    return Array.from(this.connectors.keys())
  }

  /**
   * Executes an incremental sync against registered official sources.
   * A failure in one source does NOT prevent other sources from syncing.
   */
  async runSync(options: { isManual?: boolean; sourceId?: string } = {}): Promise<DiscoverySyncReport> {
    const { isManual = false, sourceId } = options
    const nowIso = new Date().toISOString()
    const targetConnectors = sourceId
      ? Array.from(this.connectors.values()).filter(c => c.sourceInfo.id === sourceId)
      : Array.from(this.connectors.values())

    let totalFetched = 0
    let totalIngested = 0
    let totalNew = 0
    let totalUpdated = 0
    let totalClosed = 0
    const allErrors: string[] = []
    const generatedScans: ScanHistoryEntry[] = []

    for (const connector of targetConnectors) {
      const scanStartTime = Date.now()
      let result = {
        sourceId: connector.sourceInfo.id,
        itemsProcessed: 0,
        validListings: [],
        errors: [] as string[],
        durationMs: 0,
      }

      try {
        result = await connector.fetchListings() as any
      } catch (err: unknown) {
        const errorMsg = `Source ${connector.sourceInfo.name} failed: ${err instanceof Error ? err.message : String(err)}`
        result.errors.push(errorMsg)
      }

      const scanDuration = Date.now() - scanStartTime
      totalFetched += result.itemsProcessed
      allErrors.push(...result.errors)

      let newCount = 0
      let updatedCount = 0
      let closedCount = 0

      // Only perform full closure sync if fetch completed successfully without errors
      const isSuccessfulFetch = result.errors.length === 0 && result.itemsProcessed > 0

      if (result.validListings.length > 0 || isSuccessfulFetch) {
        const upsertResult = await jobRepository.upsertJobs(result.validListings as any[], {
          sourceId: connector.sourceInfo.id,
          isFullSourceSync: isSuccessfulFetch,
        })
        newCount = upsertResult.inserted
        updatedCount = upsertResult.updated
        closedCount = upsertResult.closed
        totalNew += newCount
        totalUpdated += updatedCount
        totalClosed += closedCount
        totalIngested += result.validListings.length
      }

      // Determine scan outcome
      let outcome: ScanOutcome = 'success'
      if (result.errors.length > 0 && result.validListings.length > 0) {
        outcome = 'partial_failure'
      } else if (result.errors.length > 0 && result.validListings.length === 0) {
        outcome = 'failed'
      }

      const scanEntry: ScanHistoryEntry = {
        id: `scan-${Date.now()}-${connector.sourceInfo.id}`,
        sourceId: connector.sourceInfo.id,
        sourceName: connector.sourceInfo.name,
        startedAt: new Date(scanStartTime).toISOString(),
        completedAt: nowIso,
        durationMs: scanDuration,
        outcome,
        totalFetched: result.itemsProcessed,
        newJobsDiscovered: newCount,
        existingJobsUpdated: updatedCount,
        jobsMarkedClosed: closedCount,
        unverifiedCount: 0,
        errorDetails: result.errors.length > 0 ? result.errors.slice(0, 3).join('; ') : undefined,
        isManualTrigger: isManual,
      }

      await jobRepository.recordScan(scanEntry)
      generatedScans.push(scanEntry)

      // Update active listings count in source registry
      try {
        const allJobs = await jobRepository.getJobs()
        const activeCount = allJobs.filter(
          j => j.sourceId === connector.sourceInfo.id && j.verificationStatus === 'Verified'
        ).length

        await jobRepository.updateSourceStats(connector.sourceInfo.id, {
          activeListingsCount: activeCount,
          totalDiscoveredCount: (connector.sourceInfo.totalDiscoveredCount || 0) + newCount,
        })
      } catch {
        // Non-critical telemetry update failure
      }
    }

    const overallOutcome: ScanOutcome =
      allErrors.length === 0
        ? 'success'
        : totalIngested > 0
        ? 'partial_failure'
        : 'failed'

    return {
      timestamp: nowIso,
      totalSourcesChecked: targetConnectors.length,
      totalItemsFetched: totalFetched,
      validJobsIngested: totalIngested,
      newJobsAdded: totalNew,
      existingJobsUpdated: totalUpdated,
      jobsMarkedClosed: totalClosed,
      errors: allErrors,
      outcome: overallOutcome,
      scans: generatedScans,
    }
  }
}

export const discoveryEngine = new DiscoveryEngine()
