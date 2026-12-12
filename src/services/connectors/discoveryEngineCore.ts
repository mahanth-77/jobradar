import { auditJobIdentities, reconcileJobIdentities } from '../storage/jobIdentity'
import type { ScanHistoryEntry, ScanOutcome } from '../../types/scan'
import type { IJobSourceConnector } from './types'
import {
  EMPLOYER_SOURCE_REGISTRY,
  createConnectorForSource,
} from '../registry/sourceRegistry'
import type { ATSPlatform } from '../registry/sourceRegistry'
import { WorkdayConnector, type WorkdayMeasurement } from './workdayConnector'

import { WorkdayAttemptTiming, workdayDiagnostics, type WorkdayAttemptDiagnostic } from './workdayDiagnostics'
import { WORKDAY_MAX_CONCURRENT_REQUESTS, type WorkdayCanaryScheduler } from './workdayCanaryScheduler'
import { jobRepository } from '../storage/jobRepository'

export interface CompanyScanResult {
  sourceId: string
  companyName: string
  /** Connector source type (e.g. official_api). Not the ATS platform. */
  platform: string
  /** Registered ATS platform from the source definition. Absent for injected non-registry connectors. */
  atsPlatform?: ATSPlatform
  itemsProcessed: number
  /** The existing full-source sync gate certified coverage for this scan. */
  fullSourceSync?: boolean
  relevantSWECount: number
  strictlyEligibleCount: number
  outcome: ScanOutcome
  durationMs: number
  error?: string
  lastSuccessfulScan: string | null
}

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
  companyScans?: CompanyScanResult[]
}

// In-memory description content hash cache to skip redundant classification of unchanged jobs
const jobContentHashCache = new Map<string, string>()

function computeQuickHash(str: string): string {
  let hash = 5381
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) + str.charCodeAt(i)
    hash |= 0 // Convert to 32bit integer
  }
  return hash.toString(36)
}

interface SyncOptions {
  isManual?: boolean
  sourceId?: string
  concurrency?: number
  onWorkdayAttempt?: (diagnostic: WorkdayAttemptDiagnostic) => void
}

interface WorkdayCanaryObservation {
  sourceIds: ReadonlySet<string>
  scheduler: WorkdayCanaryScheduler
  onAttempt: (diagnostic: WorkdayAttemptDiagnostic) => void
  customFetch?: typeof fetch
}

export class DiscoveryEngine {
  private connectors: Map<string, IJobSourceConnector> = new Map()

  constructor(workdayMeasurement?: WorkdayMeasurement, initialize = true) {
    if (initialize) this.registerDefaultConnectors(workdayMeasurement)
  }

  private registerDefaultConnectors(workdayMeasurement?: WorkdayMeasurement, canary?: WorkdayCanaryObservation) {
    for (const def of EMPLOYER_SOURCE_REGISTRY) {
      if (def.verifiedWorking && (!workdayMeasurement || def.platform === 'workday') && (!canary || canary.sourceIds.has(def.id))) {
        try {
          const connector = createConnectorForSource(def, canary?.customFetch, workdayMeasurement, canary?.scheduler)
          this.connectors.set(def.id, connector)
        } catch (err) {
          if (workdayMeasurement) throw new Error('Could not initialize observation connector')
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
   * Uses bounded concurrency pool (up to 10 workers), stale source prioritization,
   * per-connector timeout protection, bounded retries with backoff, and content hashing.
   * A failure in one source does NOT prevent other sources from syncing.
   */
  runSync(options: SyncOptions = {}): Promise<DiscoverySyncReport> {
    return this.run(options)
  }

  static observe(
    workdayMeasurement: WorkdayMeasurement,
    onSourceCompleted?: (completed: number) => void,
    canary?: WorkdayCanaryObservation
  ): Promise<DiscoverySyncReport> {
    const engine = new DiscoveryEngine(workdayMeasurement, !canary)
    if (canary) engine.registerDefaultConnectors(workdayMeasurement, canary)
    if (canary && engine.connectors.size !== canary.sourceIds.size) throw new Error('Invalid observation sources')
    return engine.run({}, workdayMeasurement, onSourceCompleted, canary)
  }

  private async run(
    options: SyncOptions,
    workdayMeasurement?: WorkdayMeasurement,
    onSourceCompleted?: (completed: number) => void,
    canary?: WorkdayCanaryObservation
  ): Promise<DiscoverySyncReport> {
    const { isManual = false, sourceId, concurrency = 10 } = options
    const onWorkdayAttempt = canary?.onAttempt ?? options.onWorkdayAttempt
    const nowIso = new Date().toISOString()

    let targetConnectors = sourceId
      ? Array.from(this.connectors.values()).filter(c => c.sourceInfo.id === sourceId)
      : Array.from(this.connectors.values())

    // 1. Prioritize stale and previously failing connectors first
    targetConnectors.sort((a, b) => {
      const aNever = !a.sourceInfo.lastSyncAt ? 0 : 1
      const bNever = !b.sourceInfo.lastSyncAt ? 0 : 1
      if (aNever !== bNever) return aNever - bNever

      const aFailing = a.sourceInfo.status === 'failing' ? 0 : 1
      const bFailing = b.sourceInfo.status === 'failing' ? 0 : 1
      if (aFailing !== bFailing) return aFailing - bFailing

      const aTime = a.sourceInfo.lastSyncAt ? new Date(a.sourceInfo.lastSyncAt).getTime() : 0
      const bTime = b.sourceInfo.lastSyncAt ? new Date(b.sourceInfo.lastSyncAt).getTime() : 0
      return aTime - bTime
    })

    let totalFetched = 0
    let totalIngested = 0
    let totalNew = 0
    let totalUpdated = 0
    let totalClosed = 0
    const allErrors: string[] = []
    const generatedScans: ScanHistoryEntry[] = []
    const companyScans: CompanyScanResult[] = []

    // 2. High-performance bounded concurrency worker pool
    const poolLimit = Math.max(1, Math.min(concurrency, targetConnectors.length))

    const executeConnector = async (connector: IJobSourceConnector) => {
      const registeredSource = EMPLOYER_SOURCE_REGISTRY.find(def => def.id === connector.sourceInfo.id)
      const scanStartTime = Date.now()
      let result = {
        sourceId: connector.sourceInfo.id,
        itemsProcessed: 0,
        validListings: [] as any[],
        errors: [] as string[],
        durationMs: 0,
        retrievalIncomplete: false,
        freshListingSourceId: undefined as string | undefined,
      }

      // Bound each attempt separately, including time spent waiting in the Workday queue.
      const TIMEOUT_MS = registeredSource?.platform === 'workday' ? 120_000 : registeredSource?.platform === 'smartrecruiters' ? 90_000 : 30_000
      let attempts = 0
      const MAX_ATTEMPTS = 2

      while (attempts < MAX_ATTEMPTS) {
        attempts++
        const controller = new AbortController()
        const timing = onWorkdayAttempt && registeredSource?.platform === 'workday'
          ? new WorkdayAttemptTiming()
          : undefined
        const cooldownElapsed = connector instanceof WorkdayConnector
          ? (now: number) => connector.cooldownElapsed(now)
          : () => 0
        if (timing) {
          if (canary) timing.deadlineAtMs = timing.startedAtMs + TIMEOUT_MS
          workdayDiagnostics.set(controller.signal, timing)
        }
        const deadlineAtMs = Date.now() + TIMEOUT_MS
        let timeoutSnapshot: ReturnType<WorkdayAttemptTiming['snapshot']> | undefined
        let timer: ReturnType<typeof setTimeout> | undefined
        try {
          const timeoutPromise = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              const error = new Error(`Timeout after ${TIMEOUT_MS}ms waiting for ${connector.sourceInfo.name}`)
              if (workdayMeasurement && registeredSource?.platform === 'workday') {
                workdayMeasurement.attemptTimeouts++
              }
              timeoutSnapshot = timing?.snapshot(true, cooldownElapsed)
              reject(error)
              controller.abort(error)
            }, TIMEOUT_MS)
            if (typeof timer.unref === 'function') timer.unref()
          })

          const listings = connector instanceof WorkdayConnector
            ? connector.fetchListings(undefined, controller.signal, canary ? undefined : deadlineAtMs)
            : connector.fetchListings(undefined, controller.signal)
          result = (await Promise.race([listings, timeoutPromise])) as any
          break // Success
        } catch (err: unknown) {
          const errorMsg = `Source ${connector.sourceInfo.name} failed: ${err instanceof Error ? err.message : String(err)}`
          if (attempts >= MAX_ATTEMPTS) {
            result.errors.push(errorMsg)
          } else {
            // Short backoff before 1 retry
            await new Promise(r => setTimeout(r, 400))
          }
        } finally {
          clearTimeout(timer)
          if (timing) {
            workdayDiagnostics.delete(controller.signal)
            onWorkdayAttempt?.({
              sourceId: connector.sourceInfo.id,
              attempt: attempts,
              ...(timeoutSnapshot ?? timing.snapshot(false, cooldownElapsed)),
            })
          }
        }
      }

      if (!workdayMeasurement) {
        result.validListings = reconcileJobIdentities(result.validListings)
        const identities = auditJobIdentities(result.validListings)
        if (identities.repeatedIdGroups || identities.repeatedSourceKeyGroups) {
          result.errors.push('Connector returned conflicting job identities')
          result.validListings = []
        }
      }

      const completedAt = new Date().toISOString()
      const scanDuration = Date.now() - scanStartTime
      result.durationMs = scanDuration
      const coveredSourceId = result.freshListingSourceId
      const isFullSourceSync =
        Boolean(coveredSourceId) &&
        attempts === 1 &&
        result.errors.length === 0 &&
        result.retrievalIncomplete !== true &&
        result.sourceId === connector.sourceInfo.id &&
        result.itemsProcessed > 0 &&
        result.itemsProcessed >= result.validListings.length &&
        result.validListings.every(job => job.sourceId === coveredSourceId && job.id && job.sourceJobId)

      let newCount = 0
      let updatedCount = 0
      let closedCount = 0

      if (!workdayMeasurement && (result.validListings.length > 0 || isFullSourceSync)) {
        // Compute content hashes to optimize upsert and track unchanged descriptions
        for (const job of result.validListings) {
          const hashKey = `${job.id}:${job.title}:${(job.description || '').slice(0, 100)}`
          const quickHash = computeQuickHash(hashKey)
          jobContentHashCache.set(job.id, quickHash)
        }

        const upsertResult = await jobRepository.upsertJobs(result.validListings, {
          sourceId: coveredSourceId ?? connector.sourceInfo.id,
          isFullSourceSync,
          sourceVerification: isFullSourceSync && coveredSourceId
            ? { sourceId: coveredSourceId, checkedAt: completedAt }
            : undefined,
        })
        newCount = upsertResult.inserted
        updatedCount = upsertResult.updated
        closedCount = upsertResult.closed
      }

      const retrievalFailed = result.errors.length > 0 || result.retrievalIncomplete === true
      const outcome: ScanOutcome = retrievalFailed
        ? (result.validListings.length > 0 ? 'partial_failure' : 'failed')
        : 'success'

      // Count strictly eligible software roles (<= 2 YOE or unspecified)
      const strictlyEligibleCount = result.validListings.filter(
        j => j.experienceLevel !== 'experienced_3_plus_yoe' && j.fresherCategory !== 'not_fresher_eligible'
      ).length

      const scanEntry: ScanHistoryEntry = {
        id: `scan-${Date.now()}-${connector.sourceInfo.id}`,
        sourceId: connector.sourceInfo.id,
        sourceName: connector.sourceInfo.name,
        startedAt: new Date(scanStartTime).toISOString(),
        completedAt,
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

      if (!workdayMeasurement) {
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
      }

      const compResult: CompanyScanResult = {
        sourceId: connector.sourceInfo.id,
        // Display name may include a platform suffix (e.g. "Bank of America (WORKDAY)").
        // Canonical attribution is resolved from sourceId, not this string.
        companyName: connector.sourceInfo.name,
        // Preserve existing source-type semantics. ATS platform is separate.
        platform: connector.sourceInfo.type,
        atsPlatform: registeredSource?.platform,
        itemsProcessed: result.itemsProcessed,
        fullSourceSync: isFullSourceSync,
        relevantSWECount: result.validListings.length,
        strictlyEligibleCount,
        outcome,
        durationMs: scanDuration,
        error: result.errors.length > 0 ? result.errors[0] : undefined,
        lastSuccessfulScan: outcome === 'success' ? new Date().toISOString() : null,
      }

      return {
        itemsProcessed: result.itemsProcessed,
        validCount: result.validListings.length,
        errors: result.errors,
        newCount,
        updatedCount,
        closedCount,
        scanEntry,
        compResult,
      }
    }

    // Keep one bounded orchestration slot available to non-Workday ATS sources
    // whenever Workday sources are present. A Workday connector may spend most of
    // its attempt waiting for transport cooldown; that wait must not starve the
    // unrelated ATS platforms. The two pools share the original total pool limit.
    const workdayConnectors = targetConnectors.filter(connector =>
      EMPLOYER_SOURCE_REGISTRY.find(def => def.id === connector.sourceInfo.id)?.platform === 'workday'
    )
    const nonWorkdayConnectors = targetConnectors.filter(connector =>
      EMPLOYER_SOURCE_REGISTRY.find(def => def.id === connector.sourceInfo.id)?.platform !== 'workday'
    )
    // Workday's transport scheduler allows at most WORKDAY_MAX_CONCURRENT_REQUESTS
    // requests in flight. Do not let more discovery workers than that wait on its
    // cooldown queue; the remaining discovery capacity stays available to other ATSes.
    // Always reserve at least one non-Workday worker when both groups are present.
    const workdayWorkerBudget = Math.min(
      WORKDAY_MAX_CONCURRENT_REQUESTS,
      Math.max(1, poolLimit - (nonWorkdayConnectors.length > 0 ? 1 : 0))
    )
    const workdayPoolLimit = Math.min(workdayConnectors.length, workdayWorkerBudget)
    const nonWorkdayPoolLimit = Math.min(nonWorkdayConnectors.length, poolLimit - workdayPoolLimit)

    const runPool = async (connectors: IJobSourceConnector[], workerLimit: number) => {
      let index = 0
      const workers = Array.from({ length: workerLimit }, async () => {
        while (index < connectors.length) {
          const connector = connectors[index++]
          if (!connector) break
          const res = await executeConnector(connector)

          totalFetched += res.itemsProcessed
          totalIngested += res.validCount
          totalNew += res.newCount
          totalUpdated += res.updatedCount
          totalClosed += res.closedCount
          allErrors.push(...res.errors)
          generatedScans.push(res.scanEntry)
          companyScans.push(res.compResult)
          onSourceCompleted?.(companyScans.length)
        }
      })
      await Promise.all(workers)
    }

    if (poolLimit === 1) {
      // With one total slot there is no capacity to reserve. Preserve the original
      // serial behavior so neither platform class is silently skipped.
      await runPool(targetConnectors, 1)
    } else {
      await Promise.all([
        runPool(workdayConnectors, workdayPoolLimit),
        runPool(nonWorkdayConnectors, nonWorkdayPoolLimit),
      ])
    }

    const overallOutcome: ScanOutcome =
      companyScans.every(scan => scan.outcome === 'success')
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
      companyScans,
    }
  }
}
