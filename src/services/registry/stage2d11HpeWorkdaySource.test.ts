import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'
import { EMPLOYER_SOURCE_REGISTRY, findDuplicateSourceIds } from './sourceRegistry'
import { resolveScanAttribution } from './companyCoverage'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'

const canonicalInventory = canonicalInventoryData as CanonicalCompanyRecord[]

const HPE = {
  id: 'src-workday-hpe',
  companyName: 'Hewlett Packard Enterprise (HPE)',
  canonicalId: 'comp-hewlett-packard-enterprise--hpe-',
  platform: 'workday' as const,
  boardToken: 'hpe:wd5:Jobsathpe',
  careersUrl: 'https://careers.hpe.com/',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'hpe', host: 'wd5', site: 'Jobsathpe' },
}

describe('Stage 2D.11 — HPE Workday source', () => {
  it('adds the exact HPE Workday configuration', () => {
    const source = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === HPE.id)
    expect(source, 'missing HPE source').toBeDefined()
    expect(source!.platform).toBe('workday')
    expect(source!.companyName).toBe(HPE.companyName)
    expect(source!.boardToken).toBe(HPE.boardToken)
    expect(source!.careersUrl).toBe(HPE.careersUrl)
    expect(source!.workdayConfig).toEqual(HPE.workdayConfig)
    expect(source!.verifiedWorking).toBe(true)
  })

  it('keeps the new source ID unique across the full registry', () => {
    expect(findDuplicateSourceIds(EMPLOYER_SOURCE_REGISTRY)).toEqual([])
    const registryIds = EMPLOYER_SOURCE_REGISTRY.map(s => s.id)
    expect(registryIds.filter(id => id === HPE.id)).toEqual([HPE.id])
    expect(EMPLOYER_SOURCE_REGISTRY.filter(s => s.companyName === HPE.companyName)).toHaveLength(1)
  })

  it('resolves the source through the real registry and actual inventory record', () => {
    expect(canonicalInventory).toHaveLength(452)
    const record = canonicalInventory.find(c => c.id === HPE.canonicalId)
    expect(record, 'missing inventory record for HPE').toBeDefined()
    expect(record!.canonicalName).toBe(HPE.companyName)
    expect(record!.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(['Automated scanning enabled', 'Scan failed', 'Partial scan failure']).toContain(record!.scanningStatus)
    expect(record!.atsProvider).toBe(HPE.atsProvider)
    expect(record!.careersUrl).toBe(HPE.careersUrl)
    expect(record!.officialCareersUrl).toBe(HPE.careersUrl)
    expect(record!.missingReason).toBeNull()

    const attr = resolveScanAttribution(
      { sourceId: HPE.id, companyName: HPE.companyName } as CompanyScanResult,
      EMPLOYER_SOURCE_REGISTRY,
      canonicalInventory
    )
    expect(attr.kind).toBe('canonical')
    if (attr.kind === 'canonical') {
      expect(attr.company.canonicalName).toBe(HPE.companyName)
      expect(attr.company.id).toBe(HPE.canonicalId)
      expect(attr.source.id).toBe(HPE.id)
      expect(attr.source.platform).toBe(HPE.platform)
      expect(attr.source.boardToken).toBe(HPE.boardToken)
      expect(attr.source.workdayConfig).toEqual(HPE.workdayConfig)
    }
  })

  it('rejects an otherwise matching source when verifiedWorking is false', () => {
    const verified = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === HPE.id)!
    const unverified = { ...verified, verifiedWorking: false }
    const inventory = [canonicalInventory.find(c => c.id === HPE.canonicalId)!]
    const attr = resolveScanAttribution(
      { sourceId: unverified.id, companyName: unverified.companyName } as CompanyScanResult,
      [unverified],
      inventory
    )
    expect(attr.kind).toBe('unverified')
  })

  it('keeps source and public inventory copies byte-identical', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/data/canonicalCompanyInventory.json'))
    const pub = fs.readFileSync(path.join(process.cwd(), 'public/data/canonicalCompanyInventory.json'))
    expect(src.equals(pub)).toBe(true)
  })

  it('reports updated automated coverage totals', () => {
    expect(canonicalInventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'AUTOMATED_PARTIAL')).toHaveLength(103)
    expect(EMPLOYER_SOURCE_REGISTRY).toHaveLength(148)
  })
})
