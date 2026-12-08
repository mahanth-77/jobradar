import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'
import { EMPLOYER_SOURCE_REGISTRY, findDuplicateSourceIds } from './sourceRegistry'
import { resolveScanAttribution } from './companyCoverage'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'

const canonicalInventory = canonicalInventoryData as CanonicalCompanyRecord[]

const THERMO = {
  id: 'src-workday-thermo-fisher',
  companyName: 'Thermo Fisher Scientific',
  canonicalId: 'comp-thermo-fisher-scientific',
  platform: 'workday' as const,
  boardToken: 'thermofisher:wd5:thermofisherCareers',
  careersUrl: 'https://jobs.thermofisher.com/',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'thermofisher', host: 'wd5', site: 'thermofisherCareers' },
}

const GEHC = {
  id: 'src-workday-ge-healthcare',
  companyName: 'GE HealthCare',
  canonicalId: 'comp-ge-healthcare',
  platform: 'workday' as const,
  boardToken: 'gehc:wd5:GEHC_ExternalSite',
  careersUrl: 'https://careers.gehealthcare.com/',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'gehc', host: 'wd5', site: 'GEHC_ExternalSite' },
}

const SOURCES = [THERMO, GEHC]

describe('Stage 2D.16 — Thermo Fisher and GE HealthCare Workday sources', () => {
  it.each(SOURCES)('adds the exact $companyName Workday configuration', (expected) => {
    const source = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === expected.id)
    expect(source, `missing ${expected.companyName} source`).toBeDefined()
    expect(source!.platform).toBe('workday')
    expect(source!.companyName).toBe(expected.companyName)
    expect(source!.boardToken).toBe(expected.boardToken)
    expect(source!.careersUrl).toBe(expected.careersUrl)
    expect(source!.workdayConfig).toEqual(expected.workdayConfig)
    expect(source!.verifiedWorking).toBe(true)
  })

  it('keeps the new source IDs unique across the full registry', () => {
    expect(findDuplicateSourceIds(EMPLOYER_SOURCE_REGISTRY)).toEqual([])
    for (const expected of SOURCES) {
      const matches = EMPLOYER_SOURCE_REGISTRY.filter(s => s.id === expected.id)
      expect(matches).toHaveLength(1)
      expect(EMPLOYER_SOURCE_REGISTRY.filter(s => s.companyName === expected.companyName)).toHaveLength(1)
    }
  })

  it('resolves each source through the real registry and actual inventory record', () => {
    expect(canonicalInventory).toHaveLength(452)
    for (const expected of SOURCES) {
      const record = canonicalInventory.find(c => c.id === expected.canonicalId)
      expect(record, `missing inventory record for ${expected.companyName}`).toBeDefined()
      expect(record!.canonicalName).toBe(expected.companyName)
      expect(record!.integrationStatus).toBe('AUTOMATED_SUCCESS')
      expect(['Automated scanning enabled', 'Scan failed', 'Partial scan failure']).toContain(record!.scanningStatus)
      expect(record!.atsProvider).toBe(expected.atsProvider)
      expect(record!.careersUrl).toBe(expected.careersUrl)
      expect(record!.officialCareersUrl).toBe(expected.careersUrl)
      expect(record!.missingReason).toBeNull()

      const attr = resolveScanAttribution(
        { sourceId: expected.id, companyName: expected.companyName } as CompanyScanResult,
        EMPLOYER_SOURCE_REGISTRY,
        canonicalInventory
      )
      expect(attr.kind).toBe('canonical')
      if (attr.kind === 'canonical') {
        expect(attr.company.id).toBe(expected.canonicalId)
        expect(attr.source.id).toBe(expected.id)
        expect(attr.source.boardToken).toBe(expected.boardToken)
        expect(attr.source.workdayConfig).toEqual(expected.workdayConfig)
      }
    }
  })

  it('rejects an otherwise matching source when verifiedWorking is false', () => {
    for (const expected of SOURCES) {
      const verified = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === expected.id)!
      const unverified = { ...verified, verifiedWorking: false }
      const inventory = [canonicalInventory.find(c => c.id === expected.canonicalId)!]
      const attr = resolveScanAttribution(
        { sourceId: unverified.id, companyName: unverified.companyName } as CompanyScanResult,
        [unverified],
        inventory
      )
      expect(attr.kind).toBe('unverified')
    }
  })

  it('keeps source and public inventory copies byte-identical', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/data/canonicalCompanyInventory.json'))
    const pub = fs.readFileSync(path.join(process.cwd(), 'public/data/canonicalCompanyInventory.json'))
    expect(src.equals(pub)).toBe(true)
  })

  it('reports updated automated coverage totals', () => {
    expect(canonicalInventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'AUTOMATED_PARTIAL')).toHaveLength(103)
    expect(EMPLOYER_SOURCE_REGISTRY).toHaveLength(149)
  })
})
