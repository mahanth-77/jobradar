import canonicalInventory from '../data/canonicalCompanyInventory.json'
import { DiscoveryEngine } from '../services/connectors/discoveryEngineCore'
import { WorkdayCanaryScheduler, isWorkdayCanaryPolicy, type WorkdayCanaryPolicy } from '../services/connectors/workdayCanaryScheduler'
import type { WorkdayAttemptDiagnostic } from '../services/connectors/workdayDiagnostics'
import type { WorkdayMeasurement } from '../services/connectors/workdayConnector'
import { evaluateCompanyCoverage, resolveScanAttribution } from '../services/registry/companyCoverage'
import { EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'
import type { CanonicalCompanyRecord } from '../types/canonicalCompany'

// Production evidence: run 48238339558, manifest 3219cb6. Both arms use
// this same approved set, or the same explicit subset of it.
const approvedCanarySources = new Set([
  'src-workday-nvidia',
  'src-workday-adobe',
  'src-workday-salesforce',
  'src-workday-postman',
  'src-workday-thermo-fisher',
  'src-wd-kyndryl',
])

export interface WorkdayCanaryOptions {
  policy: WorkdayCanaryPolicy
  sourceIds: readonly string[]
  requestBudget: number
  customFetch?: typeof fetch
}

export function parseWorkdayCanaryOptions(policy: string, sources: string, budget: string): WorkdayCanaryOptions {
  if (!isWorkdayCanaryPolicy(policy)) throw new Error('Invalid Workday canary policy')
  if (!/^[1-9][0-9]*$/.test(budget)) throw new Error('Invalid Workday canary request budget')
  return { policy, sourceIds: sources.split(',').map(id => id.trim()), requestBudget: Number(budget) }
}

export async function measureWorkday(
  commit: string,
  onProgress?: (stage: 'collecting' | 'validating report', completed: number, total: number) => void,
  experiment?: WorkdayCanaryOptions
) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Expected a full commit SHA')

  const inventory = canonicalInventory as CanonicalCompanyRecord[]
  const ids = new Set(inventory.map(company => company.id.trim()))
  const names = new Set(inventory.map(company => company.canonicalName.trim().toLowerCase()))
  if (inventory.length !== 452 || ids.size !== 452 || names.size !== 452 ||
    ids.has('') || names.has('') || evaluateCompanyCoverage(inventory, EMPLOYER_SOURCE_REGISTRY).errors.length > 0) {
    throw new Error('Canonical coverage preflight failed')
  }

  const verifiedWorkdaySources = EMPLOYER_SOURCE_REGISTRY.filter(
    source => source.verifiedWorking && source.platform === 'workday'
  )
  const selectedIds = experiment ? new Set(experiment.sourceIds) : undefined
  if (experiment && selectedIds) {
    if (selectedIds.size < 1 || selectedIds.size > 6 || selectedIds.size !== experiment.sourceIds.length) {
      throw new Error('Expected one to six distinct Workday canary source IDs')
    }
    for (const id of selectedIds) {
      if (!approvedCanarySources.has(id) || !verifiedWorkdaySources.some(source => source.id === id)) {
        throw new Error('Unapproved or unverified Workday canary source')
      }
    }
  }
  const selectedSources = verifiedWorkdaySources.filter(source => !selectedIds || selectedIds.has(source.id))
  const expectedWorkdaySources = selectedSources.length
  const remainingSourceIds = new Set(selectedSources.map(source => source.id))
  const scheduler = experiment && new WorkdayCanaryScheduler(experiment.policy, experiment.requestBudget)
  const attempts: WorkdayAttemptDiagnostic[] = []

  const workday: WorkdayMeasurement = {
    requests: {
      firstPage: { started: 0, rateLimited: 0, exhausted: 0 },
      laterPage: { started: 0, rateLimited: 0, exhausted: 0 },
      detail: { started: 0, rateLimited: 0, exhausted: 0 },
    },
    cooldownTimerArms: 0,
    cooldownTimerDelayMs: 0,
    queuedDeadlineExpirations: 0,
    queuedDeadlineExpirationsDuringCooldown: 0,
    attemptTimeouts: 0,
  }
  onProgress?.('collecting', 0, expectedWorkdaySources)
  const report = await DiscoveryEngine.observe(workday, completed => {
    onProgress?.('collecting', completed, expectedWorkdaySources)
  }, scheduler && selectedIds ? {
    sourceIds: selectedIds,
    scheduler,
    customFetch: experiment?.customFetch,
    onAttempt: entry => attempts.push(entry),
  } : undefined)
  if (scheduler) await scheduler.waitForTransport()
  onProgress?.('validating report', report.totalSourcesChecked, expectedWorkdaySources)
  const workdaySourceOutcomes = {
    canonical: { success: 0, partial_failure: 0, failed: 0 },
    supplemental: { success: 0, partial_failure: 0, failed: 0 },
  }
  const canonicalTerminalListing429 = { firstPage: 0, laterPage: 0, failed: 0, partialFailure: 0 }
  for (const scan of report.companyScans ?? []) {
    const attribution = resolveScanAttribution(scan, EMPLOYER_SOURCE_REGISTRY, inventory)
    if (!remainingSourceIds.delete(scan.sourceId) || scan.atsPlatform !== 'workday' ||
      (attribution.kind !== 'canonical' && attribution.kind !== 'supplemental')) {
      throw new Error('Workday scan attribution validation failed')
    }

    workdaySourceOutcomes[attribution.kind][scan.outcome]++
    if (attribution.kind !== 'canonical' || scan.outcome === 'success') continue

    const match = /^Workday API returned HTTP 429 on page (\d+) \(offset: \d+\)$/.exec(scan.error ?? '')
    if (!match) continue
    canonicalTerminalListing429[match[1] === '1' ? 'firstPage' : 'laterPage']++
    canonicalTerminalListing429[scan.outcome === 'partial_failure' ? 'partialFailure' : 'failed']++
  }

  if (remainingSourceIds.size !== 0 || report.totalSourcesChecked !== expectedWorkdaySources) {
    throw new Error('Workday source count validation failed')
  }

  const requests = attempts.flatMap(attempt => attempt.requests)
  return {
    schemaVersion: scheduler ? 2 : 1,
    commit,
    startedAt: report.timestamp,
    completedAt: new Date().toISOString(),
    totalCanonicalCompanies: inventory.length,
    expectedWorkdaySources,
    workdaySourcesChecked: report.totalSourcesChecked,
    workdaySourceOutcomes,
    canonicalTerminalListing429,
    workday: scheduler ? { requests: workday.requests, attemptTimeouts: workday.attemptTimeouts } : workday,
    ...(scheduler ? {
      experiment: {
        policy: scheduler.policy,
        sourceIds: selectedSources.map(source => source.id),
        ...scheduler.summary(),
        retryCount: attempts.reduce((sum, attempt) => sum + attempt.retryCount, 0),
        queueWaitMs: requests.reduce((sum, request) => sum + request.queueWaitMs, 0),
        cooldownWaitMs: requests.reduce((sum, request) => sum + request.cooldownWaitMs, 0),
        deadlineExpirations: attempts.filter(attempt => attempt.timedOut).length,
        sources: report.companyScans?.map(({ sourceId, outcome }) => {
          const finalAttempt = attempts.findLast(attempt => attempt.sourceId === sourceId)
          return {
            sourceId,
            outcome,
            paginationComplete: finalAttempt?.paginationComplete ?? false,
            detailsPlanned: finalAttempt?.detailsPlanned ?? 0,
            detailsCompleted: finalAttempt?.detailsCompleted ?? 0,
            completed: outcome === 'success' && finalAttempt?.timedOut === false && finalAttempt.paginationComplete === true &&
              finalAttempt.detailsCompleted === finalAttempt.detailsPlanned,
          }
        }),
        attempts,
      },
    } : {}),
  }
}
