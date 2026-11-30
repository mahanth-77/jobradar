import { describe, expect, it } from 'vitest'
import { EMPLOYER_SOURCE_REGISTRY, findDuplicateSourceIds } from './sourceRegistry'
import { resolveScanAttribution, applyScanMetricsToInventory } from './companyCoverage'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'

const canonicalInventory = canonicalInventoryData as CanonicalCompanyRecord[]

const EXPECTED = [
  {
    id: 'src-workday-postman',
    companyName: 'Postman',
    tenant: 'postman',
    host: 'wd108',
    site: 'careers',
    careersUrl: 'https://www.postman.com/company/careers/open-positions/',
    boardToken: 'postman:wd108:careers',
  },
  {
    id: 'src-workday-browserstack',
    companyName: 'BrowserStack',
    tenant: 'browserstack',
    host: 'wd3',
    site: 'External',
    careersUrl: 'https://www.browserstack.com/careers',
    boardToken: 'browserstack:wd3:External',
  },
  {
    id: 'src-workday-f5',
    companyName: 'F5',
    tenant: 'ffive',
    host: 'wd5',
    site: 'f5jobs',
    careersUrl: 'https://www.f5.com/company/careers',
    boardToken: 'ffive:wd5:f5jobs',
  },
] as const

function minimalCompany(name: string): CanonicalCompanyRecord {
  return {
    id: `comp-${name.toLowerCase()}`,
    canonicalName: name,
    aliases: [],
    directorySections: [],
    directoryCategories: [],
    originalNames: [name],
    officialWebsiteUrl: '',
    officialCareersUrl: '',
    careersUrl: '',
    companyVerificationStatus: 'Company verified',
    careersVerificationStatus: 'Careers page verified',
    scanningStatus: 'Automated scanning enabled',
    verificationEvidence: '',
    atsProvider: 'workday',
    integrationStatus: 'AUTOMATED_SUCCESS',
    lastSuccessfulScan: null,
    lastSuccessfulVerification: null,
    rawPostings: 0,
    relevantSWEPostings: 0,
    strictlyEligiblePostings: 0,
    lastScanError: null,
    missingReason: undefined,
  }
}

describe('Stage 2D.4 — three verified Workday sources', () => {
  it('adds exactly the three expected Workday configurations', () => {
    for (const exp of EXPECTED) {
      const entry = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === exp.id)
      expect(entry, `missing ${exp.id}`).toBeDefined()
      expect(entry!.platform).toBe('workday')
      expect(entry!.companyName).toBe(exp.companyName)
      expect(entry!.boardToken).toBe(exp.boardToken)
      expect(entry!.careersUrl).toBe(exp.careersUrl)
      expect(entry!.workdayConfig).toEqual({
        tenant: exp.tenant,
        host: exp.host,
        site: exp.site,
      })
      expect(entry!.verifiedWorking).toBe(true)
    }
  })

  it('keeps source IDs unique across the full registry', () => {
    const dups = findDuplicateSourceIds(EMPLOYER_SOURCE_REGISTRY)
    expect(dups).toEqual([])
    const ids = EXPECTED.map(e => e.id)
    const registryIds = EMPLOYER_SOURCE_REGISTRY.map(s => s.id)
    for (const id of ids) {
      expect(registryIds.filter(x => x === id).length).toBe(1)
    }
  })

  it('resolves each source to its correct canonical inventory company', () => {
    const inventory = EXPECTED.map(e => minimalCompany(e.companyName))
    for (const exp of EXPECTED) {
      const attr = resolveScanAttribution(
        { sourceId: exp.id, companyName: exp.companyName } as CompanyScanResult,
        EMPLOYER_SOURCE_REGISTRY,
        inventory
      )
      expect(attr.kind).toBe('canonical')
      if (attr.kind === 'canonical') {
        expect(attr.company.canonicalName).toBe(exp.companyName)
        expect(attr.source.id).toBe(exp.id)
      }
    }
  })

  it('coverage accounting recognizes the three new automated sources', () => {
    const inventory = EXPECTED.map(e => minimalCompany(e.companyName))
    const scans: CompanyScanResult[] = EXPECTED.map(e => ({
      sourceId: e.id,
      companyName: e.companyName,
      platform: 'official_api',
      atsPlatform: 'workday',
      itemsProcessed: 10,
      relevantSWECount: 5,
      strictlyEligibleCount: 2,
      outcome: 'success',
      durationMs: 100,
      lastSuccessfulScan: '2026-11-23T12:00:00.000Z',
    }))
    const updated = applyScanMetricsToInventory(
      inventory,
      EMPLOYER_SOURCE_REGISTRY,
      scans,
      '2026-11-23T12:00:00.000Z'
    )
    for (const exp of EXPECTED) {
      const c = updated.find(x => x.canonicalName === exp.companyName)
      expect(c).toBeDefined()
      expect(c!.integrationStatus).toBe('AUTOMATED_SUCCESS')
      expect(c!.rawPostings).toBe(10)
    }
  })

  it('still rejects duplicate, unknown, and unverified source IDs', () => {
    const inventory = [minimalCompany('Postman')]
    const unknown = resolveScanAttribution(
      { sourceId: 'src-workday-does-not-exist', companyName: 'Postman' } as CompanyScanResult,
      EMPLOYER_SOURCE_REGISTRY,
      inventory
    )
    expect(unknown.kind).toBe('unknown')

    const missing = resolveScanAttribution(
      { sourceId: '', companyName: 'Postman' } as CompanyScanResult,
      EMPLOYER_SOURCE_REGISTRY,
      inventory
    )
    expect(missing.kind).toBe('missing')

    const dupRegistry = [
      ...EMPLOYER_SOURCE_REGISTRY,
      { ...EMPLOYER_SOURCE_REGISTRY.find(s => s.id === 'src-workday-postman')! },
    ]
    const dup = resolveScanAttribution(
      { sourceId: 'src-workday-postman', companyName: 'Postman' } as CompanyScanResult,
      dupRegistry,
      inventory
    )
    expect(dup.kind).toBe('duplicate')
  })

  it('resolves each source through the real registry and actual inventory records', () => {
    for (const exp of EXPECTED) {
      const record = canonicalInventory.find(c => c.canonicalName === exp.companyName)
      expect(record, `missing inventory record for ${exp.companyName}`).toBeDefined()
      expect(record!.integrationStatus).toBe('AUTOMATED_SUCCESS')
      expect(['Automated scanning enabled', 'Scan failed', 'Partial scan failure']).toContain(record!.scanningStatus)
      expect(record!.atsProvider).toBe('workday')
      expect(record!.careersUrl).toBe(exp.careersUrl)
      expect(record!.officialCareersUrl).toBe(exp.careersUrl)

      const attr = resolveScanAttribution(
        { sourceId: exp.id, companyName: exp.companyName } as CompanyScanResult,
        EMPLOYER_SOURCE_REGISTRY,
        canonicalInventory
      )
      expect(attr.kind).toBe('canonical')
      if (attr.kind === 'canonical') {
        expect(attr.company.canonicalName).toBe(exp.companyName)
        expect(attr.company.id).toBe(record!.id)
        expect(attr.source.id).toBe(exp.id)
        expect(attr.source.workdayConfig).toEqual({
          tenant: exp.tenant,
          host: exp.host,
          site: exp.site,
        })
      }
    }
  })

  it('rejects a source with verifiedWorking false as unverified', () => {
    const verified = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === 'src-workday-postman')!
    const unverified = { ...verified, verifiedWorking: false }
    const inventory = [canonicalInventory.find(c => c.canonicalName === 'Postman')!]
    const attr = resolveScanAttribution(
      { sourceId: unverified.id, companyName: unverified.companyName } as CompanyScanResult,
      [unverified],
      inventory
    )
    expect(attr.kind).toBe('unverified')
    if (attr.kind === 'unverified') {
      expect(attr.source.id).toBe('src-workday-postman')
      expect(attr.source.verifiedWorking).toBe(false)
    }
  })
})
