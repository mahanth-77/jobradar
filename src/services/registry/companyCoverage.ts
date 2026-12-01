import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { DirectoryHealthSummary } from '../../types/digest'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import type { EmployerSourceDefinition } from './sourceRegistry'
import { findDuplicateSourceIds } from './sourceRegistry'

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

export type ScanAttribution =
  | { kind: 'canonical'; company: CanonicalCompanyRecord; source: EmployerSourceDefinition }
  | { kind: 'supplemental'; source: EmployerSourceDefinition }
  | { kind: 'missing' }
  | { kind: 'unknown' }
  | { kind: 'unverified'; source: EmployerSourceDefinition }
  | { kind: 'duplicate'; sourceId: string }
  | { kind: 'non-automated'; company: CanonicalCompanyRecord; source: EmployerSourceDefinition }

/**
 * Resolves a scan to a canonical company only through a unique, verified source ID.
 * Display names are never used. Unverified, unknown, missing, duplicate, and
 * supplemental sources do not receive canonical credit.
 */
export function resolveScanAttribution(
  scan: CompanyScanResult,
  registry: EmployerSourceDefinition[],
  inventory: CanonicalCompanyRecord[]
): ScanAttribution {
  if (!scan.sourceId || !scan.sourceId.trim()) return { kind: 'missing' }

  const duplicates = new Set(findDuplicateSourceIds(registry))
  if (duplicates.has(scan.sourceId)) return { kind: 'duplicate', sourceId: scan.sourceId }

  const matches = registry.filter(entry => entry.id === scan.sourceId)
  const source = matches[0]
  if (!source) return { kind: 'unknown' }
  if (!source.verifiedWorking) return { kind: 'unverified', source }

  const company = inventoryLookup(inventory).get(normalize(source.companyName))
  if (!company) return { kind: 'supplemental', source }
  if (!AUTOMATED_STATUSES.has(company.integrationStatus)) {
    return { kind: 'non-automated', company, source }
  }
  return { kind: 'canonical', company, source }
}

/**
 * Applies scan metrics to the canonical inventory using source-ID attribution.
 * Returns a new array. Does not write files.
 *
 * A company is updated only when a unique verified source maps to that company.
 * Supplemental, unknown, missing, unverified, and duplicate sources cannot
 * update any canonical record, including by display-name resemblance.
 */
export function applyScanMetricsToInventory(
  inventory: CanonicalCompanyRecord[],
  registry: EmployerSourceDefinition[],
  companyScans: CompanyScanResult[],
  timestamp: string
): CanonicalCompanyRecord[] {
  const scanByCanonical = new Map<string, CompanyScanResult>()
  for (const scan of companyScans) {
    const attribution = resolveScanAttribution(scan, registry, inventory)
    if (attribution.kind !== 'canonical') continue
    // Last attributed scan for a company wins, matching prior single-match semantics.
    scanByCanonical.set(normalize(attribution.company.canonicalName), scan)
  }

  return inventory.map(company => {
    const matchedScan = scanByCanonical.get(normalize(company.canonicalName))
    if (!matchedScan || company.scanningStatus === 'Manual careers link only') return company

    // Pipeline outcomes are success | partial_failure | failed.
    // partial_failure means the connector returned some listings and also
    // reported errors, so the returned counts are an incomplete observation
    // and must not replace last-known-good counts.
    if (matchedScan.outcome === 'failed' || matchedScan.outcome === 'partial_failure') {
      return {
        ...company,
        scanningStatus: matchedScan.outcome === 'failed' ? 'Scan failed' : 'Partial scan failure',
        integrationStatus: matchedScan.outcome === 'failed'
          ? company.integrationStatus
          : 'AUTOMATED_PARTIAL',
        lastSuccessfulScan: company.lastSuccessfulScan,
        lastScanError: matchedScan.error || 'Source returned a partial or failed result.',
        rawPostings: company.rawPostings,
        relevantSWEPostings: company.relevantSWEPostings,
        strictlyEligiblePostings: company.strictlyEligiblePostings,
      }
    }

    // success, including a genuine zero-result complete scan
    return {
      ...company,
      scanningStatus: 'Automated scanning enabled',
      integrationStatus: 'AUTOMATED_SUCCESS',
      lastSuccessfulScan: timestamp,
      lastScanError: null,
      rawPostings: matchedScan.itemsProcessed,
      relevantSWEPostings: matchedScan.relevantSWECount,
      strictlyEligiblePostings: matchedScan.strictlyEligibleCount,
    }
  })
}

/**
 * Validates that the canonical company directory remains the publication
 * contract. Registry entries outside the directory are reported as
 * supplemental sources, not credited as directory coverage.
 *
 * Attribution is resolved from the stable source ID:
 *   sourceId → unique verified registry definition → registered companyName → canonical inventory
 *
 * Display names (which may carry a platform suffix such as "Bank of America (WORKDAY)")
 * are never used as the attribution key. Platform remains the connector source type;
 * the ATS platform is carried separately on the scan result.
 */
export function evaluateCompanyCoverage(
  inventory: CanonicalCompanyRecord[],
  registry: EmployerSourceDefinition[],
  companyScans: CompanyScanResult[] = [],
  expectedSourceIds?: readonly string[]
): CoverageGateResult {
  const lookup = inventoryLookup(inventory)
  const registeredByCompany = new Map<string, EmployerSourceDefinition[]>()
  const supplemental = new Set<string>()
  const duplicateIds = new Set(findDuplicateSourceIds(registry))
  const sourceById = new Map<string, EmployerSourceDefinition>()

  for (const source of registry) {
    if (duplicateIds.has(source.id)) continue
    sourceById.set(source.id, source)
  }

  for (const source of registry.filter(entry => entry.verifiedWorking && !duplicateIds.has(entry.id))) {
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
  for (const id of [...duplicateIds].sort()) {
    errors.push(`Conflicting duplicate source ID in registry: ${id}`)
  }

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

  // Full scans supply the connector IDs captured before execution.
  if (expectedSourceIds) {
    const expected = new Set(expectedSourceIds)
    const seen = new Set<string>()
    for (const { sourceId } of companyScans) {
      if (!expected.has(sourceId)) errors.push(`Unexpected source scan result: ${sourceId}`)
      if (seen.has(sourceId)) errors.push(`Duplicate source scan result: ${sourceId}`)
      seen.add(sourceId)
    }
    for (const sourceId of expected) {
      if (!seen.has(sourceId)) errors.push(`Missing source scan result: ${sourceId}`)
    }
  }

  let automatedSuccesses = 0
  let automatedPartialFailures = 0
  let automatedFailures = 0
  for (const scan of companyScans) {
    if (!scan.sourceId || !scan.sourceId.trim()) {
      errors.push(
        `Scan result is missing a source ID and cannot be attributed: ${scan.companyName || '(unnamed)'}`
      )
      continue
    }

    if (duplicateIds.has(scan.sourceId)) {
      errors.push(
        `Scan result uses a conflicting duplicate source ID and cannot be attributed: ${scan.companyName || '(unnamed)'} (${scan.sourceId})`
      )
      continue
    }

    const source = sourceById.get(scan.sourceId)
    if (!source) {
      errors.push(
        `Scan result has an unknown source ID and cannot be attributed: ${scan.companyName || '(unnamed)'} (${scan.sourceId})`
      )
      continue
    }

    if (!source.verifiedWorking) {
      errors.push(
        `Scan result from an unverified source cannot be attributed to canonical coverage: ${source.companyName} (${scan.sourceId})`
      )
      continue
    }

    const company = lookup.get(normalize(source.companyName))
    if (!company) {
      // Verified supplemental source: registered, but outside the canonical
      // inventory. Reported in supplementalAutomatedSources; not credited.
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
