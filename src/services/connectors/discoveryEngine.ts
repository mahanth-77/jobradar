import type { ScanHistoryEntry, ScanOutcome } from '../../types/scan'
import type { IJobSourceConnector } from './types'
import {
  EMPLOYER_SOURCE_REGISTRY,
  createConnectorForSource,
} from '../registry/sourceRegistry'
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
    for (const def of EMPLOYER_SOURCE_REGISTRY) {
      if (def.verifiedWorking) {
        try {
          const connector = createConnectorForSource(def)
          this.connectors.set(def.id, connector)
        } catch (err) {
          console.warn(`[DiscoveryEngine] Could not initialize connector for ${def.companyName}:`, err)
        }
      }
    }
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

    // Process connectors in parallel batches to prevent socket/rate-limit saturation
    const BATCH_SIZE = 5
    for (let i = 0; i < targetConnectors.length; i += BATCH_SIZE) {
      const batch = targetConnectors.slice(i, i + BATCH_SIZE)
      const batchResults = await Promise.all(
        batch.map(async (connector) => {
          const scanStartTime = Date.now()
          let result = {
            sourceId: connector.sourceInfo.id,
            itemsProcessed: 0,
            validListings: [] as any[],
            errors: [] as string[],
            durationMs: 0,
          }

          try {
            result = (await connector.fetchListings()) as any
          } catch (err: unknown) {
            const errorMsg = `Source ${connector.sourceInfo.name} failed: ${err instanceof Error ? err.message : String(err)}`
            result.errors.push(errorMsg)
          }

          const scanDuration = Date.now() - scanStartTime
          const isSuccessfulFetch = result.errors.length === 0 && result.itemsProcessed > 0

          let newCount = 0
          let updatedCount = 0
          let closedCount = 0

          if (result.validListings.length > 0 || isSuccessfulFetch) {
            const upsertResult = await jobRepository.upsertJobs(result.validListings, {
              sourceId: connector.sourceInfo.id,
              isFullSourceSync: isSuccessfulFetch,
            })
            newCount = upsertResult.inserted
            updatedCount = upsertResult.updated
            closedCount = upsertResult.closed
          }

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
            completedAt: new Date().toISOString(),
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

          try {
            await jobRepository.updateSourceStats(connector.sourceInfo.id, {
              activeListingsCount: result.validListings.length,
              totalDiscoveredCount: (connector.sourceInfo.totalDiscoveredCount || 0) + newCount,
              lastSyncAt: new Date().toISOString(),
              status: outcome === 'failed' ? 'failing' : outcome === 'partial_failure' ? 'degraded' : 'healthy',
            })
          } catch {
            // Non-critical telemetry update
          }

          return {
            itemsProcessed: result.itemsProcessed,
            validCount: result.validListings.length,
            errors: result.errors,
            newCount,
            updatedCount,
            closedCount,
            scanEntry,
          }
        })
      )

      for (const res of batchResults) {
        totalFetched += res.itemsProcessed
        totalIngested += res.validCount
        totalNew += res.newCount
        totalUpdated += res.updatedCount
        totalClosed += res.closedCount
        allErrors.push(...res.errors)
        generatedScans.push(res.scanEntry)
      }

      // Small throttle between batches
      if (i + BATCH_SIZE < targetConnectors.length) {
        await new Promise(r => setTimeout(r, 100))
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
