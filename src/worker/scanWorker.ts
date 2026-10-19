import * as fs from 'node:fs'
import * as path from 'node:path'
import { discoveryEngine } from '../services/connectors/discoveryEngine'
import { jobRepository } from '../services/storage/jobRepository'
import { generateDailyDigest, formatDigestAsMarkdown } from '../services/digest/digestGenerator'
import type { JobListing } from '../types/job'
import type { DailyDigest } from '../types/digest'
import type { DiscoverySyncReport } from '../services/connectors/discoveryEngine'

export interface ScanWorkerOptions {
  outputDir?: string
  dryRun?: boolean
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

  // Pre-seed repository with previous catalog so discoveryEngine upsertJobs
  // can accurately identify already existing jobs vs newly added jobs
  if (previousCatalog.length > 0) {
    await jobRepository.loadRemoteCatalog(previousCatalog)
  }

  // 2. Run sync across all registered connectors
  console.log(`[JobRadar Worker] Running multi-source sync via DiscoveryEngine...`)
  const syncReport = await discoveryEngine.runSync({ isManual: false })

  console.log(`[JobRadar Worker] Sync complete. Outcome: ${syncReport.outcome}`)
  console.log(`[JobRadar Worker] Items Fetched: ${syncReport.totalItemsFetched}, Ingested: ${syncReport.validJobsIngested}`)
  console.log(`[JobRadar Worker] New: +${syncReport.newJobsAdded}, Updated: ${syncReport.existingJobsUpdated}, Closed: ${syncReport.jobsMarkedClosed}`)

  // 3. Get updated full catalog, ensuring zero sample records
  const allRepoJobs = await jobRepository.getJobs()
  const currentCatalog = allRepoJobs.filter(j => !j.isSampleData)

  // 4. Generate daily opportunity digest
  const digest = generateDailyDigest(currentCatalog, previousCatalog, syncReport, scanId)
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

    const compactedCatalog = currentCatalog.map(job => ({
      ...job,
      scanId,
      snapshotVersion: scanId,
      catalogGeneratedAt: syncReport.timestamp,
      description: job.description.length > 360 ? job.description.slice(0, 360).trim() + '...' : job.description,
    }))

    const manifest = {
      scanId,
      catalogueVersion: scanId,
      generatedAt: syncReport.timestamp,
      totalRecords: compactedCatalog.length,
      activeVerifiedCount: activeJobs.length,
      confirmedClosedCount: closedJobs.length,
      unverifiedCount: 0,
    }

    fs.writeFileSync(jobsJsonPath, JSON.stringify(compactedCatalog), 'utf-8')
    fs.writeFileSync(digestJsonPath, JSON.stringify(digest, null, 2), 'utf-8')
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
        fs.appendFileSync(githubSummaryFile, `\n\n${markdownSummary}\n`, 'utf-8')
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
  }
}

// CLI Execution entrypoint
const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('scanWorker.ts') || process.argv[1].endsWith('scanWorker.js'))

if (isDirectExecution) {
  executeScheduledDailyScan()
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
