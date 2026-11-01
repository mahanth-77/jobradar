import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { DirectoryHealthSummary } from '../../types/digest'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import type { EmployerSourceDefinition } from './sourceRegistry'

const AUTOMATED_STATUSES = new Set(['AUTOMATED_SUCCESS', 'AUTOMATED_PARTIAL', 'LIVE_API'])

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase()
}

function inventoryLookup(inventory: CanonicalCompanyRecord[]): Map<string, CanonicalCompanyRecord> {
  const lookup = new Map<string, CanonicalCompanyRecord>()
  for (const company of inventory) {
    for (const name of [company.canonicalName, ...company.aliases, ...company.originalNames]) {
      lookup.set(normalize(name), company)
    }
  }
  return lookup
}

export interface CoverageGateResult {
  directoryHealth: DirectoryHealthSummary
  errors: string[]
}

/**
 * Validates that the canonical company directory remains the publication
 * contract. Registry entries outside the directory are reported as
 * supplemental sources, not credited as directory coverage.
 */
export function evaluateCompanyCoverage(
  inventory: CanonicalCompanyRecord[],
  registry: EmployerSourceDefinition[],
  companyScans: CompanyScanResult[] = []
): CoverageGateResult {
  const lookup = inventoryLookup(inventory)
  const registeredByCompany = new Map<string, EmployerSourceDefinition[]>()
  const supplemental = new Set<string>()
  const configuredSourceIds = new Set(registry.filter(entry => entry.verifiedWorking).map(entry => entry.id))

  for (const source of registry.filter(entry => entry.verifiedWorking)) {
    const company = lookup.get(normalize(source.companyName))
    if (!company) {
      supplemental.add(source.id)
      continue
    }
    const sources = registeredByCompany.get(normalize(company.canonicalName)) || []
    sources.push(source)
    registeredByCompany.set(normalize(company.canonicalName), sources)
  }

  const errors: string[] = []
  const nonSuccessfulAutomatedSources: DirectoryHealthSummary['nonSuccessfulAutomatedSources'] = []
  let automatedCompanies = 0
  let careersLinkOnly = 0
  let blockedOrRestricted = 0
  let endpointUnavailable = 0
  let needsVerification = 0

  for (const company of inventory) {
    const isAutomated = AUTOMATED_STATUSES.has(company.integrationStatus)
    if (isAutomated) {
      automatedCompanies++
      if (!(registeredByCompany.get(normalize(company.canonicalName)) || []).length) {
        errors.push(`Automated directory company has no registered connector: ${company.canonicalName}`)
      }
      continue
    }

    if (!company.officialCareersUrl) {
      errors.push(`Non-automated directory company has no official careers URL: ${company.canonicalName}`)
    }
    if (company.integrationStatus === 'CAREERS_LINK_ONLY') careersLinkOnly++
    if (company.integrationStatus === 'BLOCKED_OR_RESTRICTED') blockedOrRestricted++
    if (company.integrationStatus === 'ENDPOINT_UNAVAILABLE') endpointUnavailable++
    if (company.integrationStatus === 'NEEDS_VERIFICATION') needsVerification++
  }

  let automatedSuccesses = 0
  let automatedPartialFailures = 0
  let automatedFailures = 0
  for (const scan of companyScans) {
    const company = lookup.get(normalize(scan.companyName))
    if (!company) {
      // A configured supplemental source is allowed, but it cannot count as
      // canonical directory coverage.
      // Tests and local diagnostics may inject non-registry connectors. They
      // are outside the publication contract; a configured source is not.
      if (configuredSourceIds.has(scan.sourceId) && !supplemental.has(scan.sourceId)) {
        errors.push(`Scan result cannot be attributed to a canonical company: ${scan.companyName} (${scan.sourceId})`)
      }
      continue
    }
    if (!AUTOMATED_STATUSES.has(company.integrationStatus)) {
      errors.push(`Non-automated directory company produced an automated scan: ${company.canonicalName}`)
      continue
    }
    if (scan.outcome === 'success') automatedSuccesses++
    else if (scan.outcome === 'partial_failure') automatedPartialFailures++
    else automatedFailures++

    if (scan.outcome !== 'success') {
      nonSuccessfulAutomatedSources.push({
        companyName: company.canonicalName,
        sourceId: scan.sourceId,
        status: scan.outcome,
        reason: scan.error || 'Source returned a partial or failed result.',
      })
    }
  }

  return {
    errors,
    directoryHealth: {
      totalCanonicalCompanies: inventory.length,
      automatedCompanies,
      automatedSuccesses,
      automatedPartialFailures,
      automatedFailures,
      careersLinkOnly,
      blockedOrRestricted,
      endpointUnavailable,
      needsVerification,
      supplementalAutomatedSources: supplemental.size,
      nonSuccessfulAutomatedSources,
    },
  }
}
