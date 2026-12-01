import canonicalInventory from '../data/canonicalCompanyInventory.json'
import { DiscoveryEngine } from '../services/connectors/discoveryEngineCore'
import type { WorkdayMeasurement } from '../services/connectors/workdayConnector'
import { evaluateCompanyCoverage, resolveScanAttribution } from '../services/registry/companyCoverage'
import { EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'
import type { CanonicalCompanyRecord } from '../types/canonicalCompany'

export async function measureWorkday(
  commit: string,
  onProgress?: (stage: 'collecting' | 'validating report', completed: number, total: number) => void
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
  const expectedWorkdaySources = verifiedWorkdaySources.length
  const remainingSourceIds = new Set(verifiedWorkdaySources.map(source => source.id))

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
  })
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

  return {
    schemaVersion: 1,
    commit,
    startedAt: report.timestamp,
    completedAt: new Date().toISOString(),
    totalCanonicalCompanies: inventory.length,
    expectedWorkdaySources,
    workdaySourcesChecked: report.totalSourcesChecked,
    workdaySourceOutcomes,
    canonicalTerminalListing429,
    workday,
  }
}
