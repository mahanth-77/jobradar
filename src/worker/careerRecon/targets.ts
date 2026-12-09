import inventory from '../../data/canonicalCompanyInventory.json'
import { resolveScanAttribution } from '../../services/registry/companyCoverage'
import { EMPLOYER_SOURCE_REGISTRY } from '../../services/registry/sourceRegistry'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { CompanyScanResult } from '../../services/connectors/discoveryEngineCore'

export function canonicalTargets(canonical = inventory as CanonicalCompanyRecord[]) {
  const registry = new Map<string, string[]>()
  for (const source of EMPLOYER_SOURCE_REGISTRY) {
    const match = resolveScanAttribution({ sourceId: source.id } as CompanyScanResult, EMPLOYER_SOURCE_REGISTRY, canonical)
    if (match.kind === 'canonical') {
      const ids = registry.get(match.company.id) ?? []
      ids.push(source.id)
      registry.set(match.company.id, ids)
    }
  }
  return canonical.map(company => ({
    id: company.id, name: company.canonicalName, url: company.officialCareersUrl,
    aliases: company.aliases, officialWebsite: company.officialWebsiteUrl,
    careersVerified: company.careersVerificationStatus === 'Careers page verified',
    registrySources: registry.get(company.id) ?? [],
  }))
}
