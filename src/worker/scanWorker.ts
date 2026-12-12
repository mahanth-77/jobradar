import { auditJobIdentities, reconcileJobIdentities } from '../services/storage/jobIdentity'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { discoveryEngine } from '../services/connectors/discoveryEngine'
import type { DiscoverySyncReport } from '../services/connectors/discoveryEngine'
import { jobRepository } from '../services/storage/jobRepository'
import { generateDailyDigest, formatDigestAsMarkdown, formatDigestForGitHubStepSummary } from '../services/digest/digestGenerator'
import type { JobListing } from '../types/job'
import type { DailyDigest } from '../types/digest'
import type { CanonicalCompanyRecord } from '../types/canonicalCompany'
import { EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'
import { applyScanMetricsToInventory, evaluateCompanyCoverage } from '../services/registry/companyCoverage'
import type { Transport } from './careerRecon/transport'
import { canonicalTargets } from './careerRecon/targets'
import { extractDirectory, selectDirectoryJobs } from './directoryExtraction/run'
import { fingerprintInventory, readWorkflowIdentity, summarizeEligibility } from './scanSnapshot'

const DIRECTORY_BUDGET_MS = 8 * 60_000

type DirectoryResult = Awaited<ReturnType<typeof extractDirectory>>
type DirectoryExtractionRow = DirectoryResult['companies'][number] | {
  id: string
  name: string
  status: 'not_checked'
  reason: 'supplemental_pass_failed' | 'supplemental_budget_exceeded'
  listings: 0
  publishable: 0
  paginationVerified: false
  published?: number
  lastSuccessfulVerification?: string
  successFactorsProgress?: DirectoryResult['companies'][number]['successFactorsProgress']
}
type DirectoryExtractionRun =
  | { status: 'completed' }
  | { status: 'failed' | 'timed_out'; reason: 'supplemental_pass_failed' | 'supplemental_budget_exceeded' }

export interface ScanWorkerOptions {
  outputDir?: string
  dryRun?: boolean
  directoryExtraction?: boolean
  directoryTransport?: Transport
  directoryEvidencePaths?: string[]
  customFetch?: typeof fetch
}

export interface ScanWorkerResult {
  scanId: string
  timestamp: string
  syncReport: DiscoverySyncReport
  digest: DailyDigest
  markdownSummary: string
  outputPaths: {
    jobsJson?: string
    digestJson?: string
    digestMd?: string
    manifestJson?: string
  }
  coverageErrors: string[]
}

/**
 * Executes a full background daily scan across all registered live connectors,
 * computes diffs against the previous catalog, generates a daily digest,
 * and persists the updated snapshot to static JSON feeds and markdown artifacts.
 */
export async function executeScheduledDailyScan(
  options: ScanWorkerOptions = {}
): Promise<ScanWorkerResult> {
  const scanStartTime = new Date()
  const scanId = `scan-${scanStartTime.toISOString().replace(/[:.]/g, '-')}`
  const targetDir = options.outputDir || path.resolve(process.cwd(), 'public', 'data')

  const inventoryPath = path.resolve(process.cwd(), 'src', 'data', 'canonicalCompanyInventory.json')
  let inventory: CanonicalCompanyRecord[]
  try {
    inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf-8')) as CanonicalCompanyRecord[]
  } catch (error) {
    throw new Error(`Company coverage gate failed: Could not load canonical company inventory: ${error instanceof Error ? error.message : String(error)}`)
  }
  const provenance = {
    ...readWorkflowIdentity(),
    inventoryBaselineSha256: fingerprintInventory(inventory),
  }

  console.log(`[JobRadar Worker] Starting scheduled daily scan: ${scanId}`)
  console.log(`[JobRadar Worker] Output directory: ${targetDir}`)

  // 1. Read previous catalog if it exists on disk
  let previousCatalog: JobListing[] = []
  const previousJobsPath = path.join(targetDir, 'latest-jobs.json')

  if (fs.existsSync(previousJobsPath)) {
    try {
      const raw = fs.readFileSync(previousJobsPath, 'utf-8')
      const parsed = JSON.parse(raw) as JobListing[]
      previousCatalog = parsed.filter(j => !j.isSampleData)
      console.log(`[JobRadar Worker] Loaded previous catalog: ${previousCatalog.length} jobs`)
    } catch (err) {
      console.warn(`[JobRadar Worker] Could not parse existing catalog from ${previousJobsPath}:`, err)
    }
  } else {
    // Seed initial previous catalog from repository state
    const rawBaseline = await jobRepository.getJobs()
    previousCatalog = rawBaseline.filter(j => !j.isSampleData)
    console.log(`[JobRadar Worker] Initialized baseline catalog from local repository: ${previousCatalog.length} jobs`)
  }

  previousCatalog = reconcileJobIdentities(previousCatalog)
  const baselineIdentities = auditJobIdentities(previousCatalog)
  if (baselineIdentities.repeatedIdGroups || baselineIdentities.repeatedSourceKeyGroups) {
    throw new Error(`Unresolved identities in previous catalog: ${JSON.stringify(baselineIdentities)}`)
  }

  // Pre-seed repository with previous catalog so discoveryEngine upsertJobs
  // can accurately identify already existing jobs vs newly added jobs
  if (previousCatalog.length > 0) {
    await jobRepository.loadRemoteCatalog(previousCatalog)
  }

  // 2. Run sync across all registered connectors
  console.log(`[JobRadar Worker] Running multi-source sync via DiscoveryEngine...`)
  const expectedSourceIds = discoveryEngine.getRegisteredSourceIds()
  const syncReport = await discoveryEngine.runSync({
    isManual: false,
    onWorkdayAttempt: diagnostic => {
      console.log(`[Workday attempt] ${JSON.stringify({ scanId, ...diagnostic })}`)
    },
  })

  console.log(`[JobRadar Worker] Sync complete. Outcome: ${syncReport.outcome}`)
  console.log(`[JobRadar Worker] Items Fetched: ${syncReport.totalItemsFetched}, Ingested: ${syncReport.validJobsIngested}`)
  console.log(`[JobRadar Worker] New: +${syncReport.newJobsAdded}, Updated: ${syncReport.existingJobsUpdated}, Closed: ${syncReport.jobsMarkedClosed}`)

  // Directory retrieval is additive. Unreviewed boards do not enter ingestion
  // and the supplemental batch never supplies an absence-closure certificate.
  let directoryExtraction: DirectoryExtractionRow[] | undefined
  let directoryExtractionRun: DirectoryExtractionRun | undefined
  if (options.directoryExtraction) {
    const targets = canonicalTargets(inventory)
    const priorReports: unknown[] = []
    for (const file of [path.join(targetDir, 'latest-manifest.json'), ...(options.directoryEvidencePaths ?? [])]) {
      try {
        if (fs.statSync(file).size <= 16 * 1024 * 1024) priorReports.push(JSON.parse(fs.readFileSync(file, 'utf-8')))
      } catch { /* Historical evidence is optional. */ }
    }
    const controller = new AbortController()
    const startedAt = performance.now()
    let deadline: ReturnType<typeof setTimeout> | undefined
    let extracted: DirectoryResult | undefined
    try {
      const timeout = new Promise<never>((_, reject) => {
        deadline = setTimeout(() => {
          const error = new Error('Supplemental directory budget exceeded')
          controller.abort(error)
          reject(error)
        }, DIRECTORY_BUDGET_MS)
      })
      const result = await Promise.race([extractDirectory(targets, syncReport.companyScans ?? [], {
        timestamp: syncReport.timestamp,
        transport: options.directoryTransport,
        signal: controller.signal,
        priorReports,
      }), timeout])
      // Cooperative readers can catch an abort and still return accumulated jobs.
      if (controller.signal.aborted || performance.now() - startedAt >= DIRECTORY_BUDGET_MS) {
        throw new Error('Supplemental directory budget exceeded')
      }
      extracted = result
      directoryExtractionRun = { status: 'completed' }
    } catch {
      const timedOut = controller.signal.aborted || performance.now() - startedAt >= DIRECTORY_BUDGET_MS
      const reason = timedOut ? 'supplemental_budget_exceeded' : 'supplemental_pass_failed'
      directoryExtractionRun = { status: timedOut ? 'timed_out' : 'failed', reason }
      directoryExtraction = targets.map(({ id, name }) => ({
        id, name, status: 'not_checked', reason, listings: 0, publishable: 0, paginationVerified: false,
      }))
      console.warn(`[JobRadar Worker] Supplemental directory extraction ${directoryExtractionRun.status}. Continuing with registered results and retained jobs.`)
    } finally {
      clearTimeout(deadline)
    }

    if (extracted) {
      directoryExtraction = extracted.companies
      const eligible = selectDirectoryJobs(extracted.jobs, await jobRepository.getJobs())
      const byCompany = new Map<string, number>()
      for (const job of eligible) {
        byCompany.set(job.sourceId, (byCompany.get(job.sourceId) ?? 0) + 1)
      }
      for (const company of extracted.companies) company.publishable = company.sourceId ? byCompany.get(company.sourceId) ?? 0 : 0
      syncReport.totalItemsFetched += extracted.companies.filter(company => company.sourceId)
        .reduce((sum, company) => sum + company.listings, 0)
      if (eligible.length) {
        const upsert = await jobRepository.upsertJobs(eligible)
        syncReport.validJobsIngested += eligible.length
        syncReport.newJobsAdded += upsert.inserted
        syncReport.existingJobsUpdated += upsert.updated
      }
    }

    try {
      const previous = priorReports.find(report => Array.isArray((report as { directoryExtraction?: unknown } | null)?.directoryExtraction))
      const prior = (previous as { directoryExtraction?: unknown } | null)?.directoryExtraction
      if (Array.isArray(prior)) {
        const dates = new Map(prior.flatMap(row => typeof row?.id === 'string' &&
          typeof row.lastSuccessfulVerification === 'string' && Number.isFinite(Date.parse(row.lastSuccessfulVerification))
          ? [[row.id, row.lastSuccessfulVerification] as const] : []))
        const progress = new Map(prior.map(row => [row?.id, row?.successFactorsProgress]))
        for (const company of directoryExtraction ?? []) {
          company.lastSuccessfulVerification ??= dates.get(company.id)
          if (!('listingIndexComplete' in company) || !company.listingIndexComplete) {
            company.successFactorsProgress ??= progress.get(company.id)
          }
        }
      }
    } catch { /* A missing prior report does not affect current extraction. */ }
  }

  // 3. Get updated full catalog, ensuring zero sample records
  const allRepoJobs = await jobRepository.getJobs()
  if (directoryExtraction) {
    const registeredByCompany = new Map(canonicalTargets(inventory).map(target => [target.id, target.registrySources]))
    const activeBySource = new Map<string, number>()
    const activeSupplemental = new Map<string, number>()
    for (const job of allRepoJobs) {
      if (!job.isSampleData && job.verificationStatus === 'Verified') {
        activeBySource.set(job.sourceId, (activeBySource.get(job.sourceId) ?? 0) + 1)
        const companyId = /^directory-(?:html|structured|ats-[a-z_]+)-(comp-.+)$/.exec(job.sourceId)?.[1]
        if (companyId) activeSupplemental.set(companyId, (activeSupplemental.get(companyId) ?? 0) + 1)
      }
    }
    for (const company of directoryExtraction) {
      const sources = registeredByCompany.get(company.id) ?? []
      company.published = (activeSupplemental.get(company.id) ?? 0) +
        sources.reduce((count, source) => count + (activeBySource.get(source) ?? 0), 0)
    }
  }
  let currentCatalog = allRepoJobs.filter(j => !j.isSampleData)

  // Safety guard: Preserve previous catalog if sync completely failed or yielded 0 records
  if (currentCatalog.length === 0 && previousCatalog.length > 0) {
    console.warn(`[JobRadar Worker] Sync produced 0 records; preserving previous catalog of ${previousCatalog.length} jobs`)
    currentCatalog = previousCatalog
  }

  const coverage = evaluateCompanyCoverage(inventory, EMPLOYER_SOURCE_REGISTRY, syncReport.companyScans, expectedSourceIds)

  // Publication must never claim complete directory coverage when its contract
  // is broken. Source outages remain reportable partial failures, not gate errors.
  if (coverage.errors.length > 0) {
    throw new Error(`Company coverage gate failed:\n${coverage.errors.join('\n')}`)
  }

  // 4. Generate daily opportunity digest
  const digest = generateDailyDigest(currentCatalog, previousCatalog, syncReport, scanId, coverage.directoryHealth)
  const activeJobs = currentCatalog.filter(j => j.verificationStatus === 'Verified')
  const closedJobs = currentCatalog.filter(j => j.verificationStatus === 'Closed')

  // Guarantee exact count synchronization between digest summary and catalog
  digest.summaryCounts.totalActiveJobs = activeJobs.length
  digest.summaryCounts.confirmedClosedCount = closedJobs.length

  const markdownSummary = formatDigestAsMarkdown(digest)

  const outputPaths: { jobsJson?: string; digestJson?: string; digestMd?: string; manifestJson?: string } = {}

  // 5. Persist artifacts if not in dryRun mode
  if (!options.dryRun) {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true })
    }

    const jobsJsonPath = path.join(targetDir, 'latest-jobs.json')
    const digestJsonPath = path.join(targetDir, 'latest-digest.json')
    const digestMdPath = path.join(targetDir, 'latest-digest.md')
    const manifestJsonPath = path.join(targetDir, 'latest-manifest.json')
    const inventoryJsonPath = path.join(targetDir, 'canonicalCompanyInventory.json')
    const updatedInventory = applyScanMetricsToInventory(
      inventory, EMPLOYER_SOURCE_REGISTRY, syncReport.companyScans || [], syncReport.timestamp
    )
    const inventoryJson = JSON.stringify(updatedInventory, null, 2)
    fs.writeFileSync(inventoryJsonPath, inventoryJson, 'utf-8')
    if (!options.outputDir) fs.writeFileSync(inventoryPath, inventoryJson, 'utf-8')
    console.log(`[JobRadar Worker] Updated canonical company inventory (${updatedInventory.length} companies)`)

    const compactedCatalog = currentCatalog.map(job => ({
      ...job,
      scanId,
      snapshotVersion: scanId,
      catalogGeneratedAt: syncReport.timestamp,
      description: job.description.length > 360 ? job.description.slice(0, 360).trim() + '...' : job.description,
    }))

    // Reconcile eligibility against the compacted feed readers actually receive.
    const eligibility = summarizeEligibility(compactedCatalog.filter(job => job.verificationStatus === 'Verified'))
    const { targetEligibleFeedCount, excludedOver2Yoe, manualReview } = eligibility

    // Ingestion accounting breakdown
    const rawSourceItemsFetched = syncReport.totalItemsFetched
    const validJobsIngestedThisScan = syncReport.validJobsIngested
    const newJobsAdded = syncReport.newJobsAdded
    const existingJobsUpdated = syncReport.existingJobsUpdated
    const unchangedJobsReverified = Math.max(0, validJobsIngestedThisScan - (newJobsAdded + existingJobsUpdated))
    const jobsMarkedClosedThisScan = syncReport.jobsMarkedClosed
    const recordsRetainedFromPreviousScans = Math.max(0, compactedCatalog.length - validJobsIngestedThisScan)

    // Invariant Checks
    const invariantActiveClosedTotal = activeJobs.length + closedJobs.length === compactedCatalog.length
    const invariantActiveBreakdown =
      targetEligibleFeedCount + excludedOver2Yoe + manualReview === activeJobs.length
    const invariantIngestedComponents =
      newJobsAdded + existingJobsUpdated + unchangedJobsReverified === validJobsIngestedThisScan
    const invariantIngestedPlusRetained =
      validJobsIngestedThisScan + recordsRetainedFromPreviousScans === compactedCatalog.length

    if (!invariantActiveClosedTotal || !invariantActiveBreakdown) {
      console.warn(`[JobRadar Worker] Invariant Warning: count reconciliation mismatch!`, {
        activeVerified: activeJobs.length,
        closed: closedJobs.length,
        total: compactedCatalog.length,
        activeBreakdownSum: targetEligibleFeedCount + excludedOver2Yoe + manualReview,
      })
    }

    const manifest = {
      scanId,
      catalogueVersion: scanId,
      provenance,
      generatedAt: syncReport.timestamp,
      totalRecords: compactedCatalog.length,
      activeVerifiedCount: activeJobs.length,
      confirmedClosedCount: closedJobs.length,
      unverifiedCount: 0,
      scanMetrics: {
        rawSourceItemsFetched,
        validJobsIngestedThisScan,
        newJobsAdded,
        existingJobsUpdated,
        unchangedJobsReverified,
        jobsMarkedClosedThisScan,
        recordsRetainedFromPreviousScans,
      },
      eligibilityAccounting: {
        ...eligibility,
        confirmedClosed: closedJobs.length,
        invariantsVerified:
          invariantActiveClosedTotal &&
          invariantActiveBreakdown &&
          invariantIngestedComponents &&
          invariantIngestedPlusRetained,
      },
      directoryAccounting: coverage.directoryHealth,
      directoryExtraction,
      directoryExtractionRun,
    }

    fs.writeFileSync(jobsJsonPath, JSON.stringify(compactedCatalog), 'utf-8')
    fs.writeFileSync(digestJsonPath, JSON.stringify(digest), 'utf-8')
    fs.writeFileSync(digestMdPath, markdownSummary, 'utf-8')
    fs.writeFileSync(manifestJsonPath, JSON.stringify(manifest, null, 2), 'utf-8')

    outputPaths.jobsJson = jobsJsonPath
    outputPaths.digestJson = digestJsonPath
    outputPaths.digestMd = digestMdPath
    outputPaths.manifestJson = manifestJsonPath

    console.log(`[JobRadar Worker] Saved catalog snapshot to: ${jobsJsonPath}`)
    console.log(`[JobRadar Worker] Saved daily digest to: ${digestJsonPath}`)
    console.log(`[JobRadar Worker] Saved markdown report to: ${digestMdPath}`)
    console.log(`[JobRadar Worker] Saved manifest to: ${manifestJsonPath}`)

    // Also support GitHub Step Summary in CI
    const githubSummaryFile = process.env.GITHUB_STEP_SUMMARY
    if (githubSummaryFile) {
      try {
        fs.appendFileSync(githubSummaryFile, `\n${formatDigestForGitHubStepSummary(digest)}`, 'utf-8')
        console.log(`[JobRadar Worker] Appended report to GITHUB_STEP_SUMMARY`)
      } catch (summaryErr) {
        console.warn(`[JobRadar Worker] Could not write to GITHUB_STEP_SUMMARY:`, summaryErr)
      }
    }
  }

  return {
    scanId,
    timestamp: syncReport.timestamp,
    syncReport,
    digest,
    markdownSummary,
    outputPaths,
    coverageErrors: coverage.errors,
  }
}

// Protect against transient Node.js Undici socket reset assertions
process.on('uncaughtException', (err: any) => {
  if (err && (err.code === 'ERR_ASSERTION' || err.name === 'AssertionError') && String(err.stack).includes('undici')) {
    console.warn(`[JobRadar Worker] Handled transient Node.js undici socket assertion:`, err.message)
    return
  }
  console.error(`[JobRadar Worker] Fatal uncaught exception:`, err)
  process.exit(1)
})

// CLI Execution entrypoint
const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('scanWorker.ts') || process.argv[1].endsWith('scanWorker.js'))

if (isDirectExecution) {
  executeScheduledDailyScan({ directoryExtraction: process.env.JOBRADAR_DIRECTORY_EXTRACTION === '1',
    directoryEvidencePaths: process.env.JOBRADAR_DIRECTORY_EVIDENCE?.split(path.delimiter).filter(Boolean) })
    .then(result => {
      console.log(`[JobRadar Worker] Scan finished successfully. ID: ${result.scanId}`)
      if (result.syncReport.outcome === 'failed') {
        console.error(`[JobRadar Worker] All sources failed during execution!`)
        process.exit(1)
      } else {
        process.exit(0)
      }
    })
    .catch(err => {
      console.error(`[JobRadar Worker] Unhandled failure during scan:`, err)
      process.exit(1)
    })
}
