import canonicalInventory from '../data/canonicalCompanyInventory.json'
import { DiscoveryEngine } from '../services/connectors/discoveryEngine'
import type { WorkdayMeasurement } from '../services/connectors/workdayConnector'
import { evaluateCompanyCoverage } from '../services/registry/companyCoverage'
import { EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'
import type { CanonicalCompanyRecord } from '../types/canonicalCompany'

export async function measureWorkday(commit: string) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Expected a full commit SHA')

  const inventory = canonicalInventory as CanonicalCompanyRecord[]
  const baseline = evaluateCompanyCoverage(inventory, EMPLOYER_SOURCE_REGISTRY)
  if (inventory.length !== 452 || baseline.errors.length > 0) {
    throw new Error('Canonical coverage preflight failed')
  }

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
  const report = await DiscoveryEngine.observe(workday)
  const coverage = evaluateCompanyCoverage(inventory, EMPLOYER_SOURCE_REGISTRY, report.companyScans)
  const expectedSources = EMPLOYER_SOURCE_REGISTRY.filter(source => source.verifiedWorking).length
  if (coverage.errors.length > 0 || report.totalSourcesChecked !== expectedSources) {
    throw new Error('Scan coverage validation failed')
  }

  const {
    totalCanonicalCompanies, automatedCompanies, automatedSuccesses,
    automatedPartialFailures, automatedFailures, supplementalAutomatedSources,
    nonSuccessfulAutomatedSources,
  } = coverage.directoryHealth

  const canonicalTerminalListing429 = { firstPage: 0, laterPage: 0, failed: 0, partialFailure: 0 }
  for (const source of nonSuccessfulAutomatedSources) {
    const match = /^Workday API returned HTTP 429 on page (\d+) \(offset: \d+\)$/.exec(source.reason)
    if (!match) continue
    canonicalTerminalListing429[match[1] === '1' ? 'firstPage' : 'laterPage']++
    canonicalTerminalListing429[source.status === 'partial_failure' ? 'partialFailure' : 'failed']++
  }

  return {
    schemaVersion: 1,
    commit,
    startedAt: report.timestamp,
    completedAt: new Date().toISOString(),
    registeredSourcesChecked: report.totalSourcesChecked,
    canonical: {
      totalCanonicalCompanies, automatedCompanies, automatedSuccesses,
      automatedPartialFailures, automatedFailures, supplementalAutomatedSources,
    },
    workdaySourceOutcomes: (report.companyScans ?? []).reduce((counts, scan) => {
      if (scan.atsPlatform === 'workday') counts[scan.outcome]++
      return counts
    }, { success: 0, partial_failure: 0, failed: 0 }),
    canonicalTerminalListing429,
    workday,
  }
}
