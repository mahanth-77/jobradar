import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'
import { EMPLOYER_SOURCE_REGISTRY, findDuplicateSourceIds } from './sourceRegistry'
import { resolveScanAttribution } from './companyCoverage'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'

const canonicalInventory = canonicalInventoryData as CanonicalCompanyRecord[]

const COHESITY = {
  id: 'src-workday-cohesity',
  companyName: 'Cohesity',
  canonicalId: 'comp-cohesity',
  platform: 'workday' as const,
  boardToken: 'cohesity:wd5:Cohesity_Careers',
  careersUrl: 'https://www.cohesity.com/company/careers/',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'cohesity', host: 'wd5', site: 'Cohesity_Careers' },
}

describe('Stage 2D.8.2 — Cohesity Workday source', () => {
  it('adds the exact Cohesity Workday configuration', () => {
    const source = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === COHESITY.id)
    expect(source, 'missing Cohesity source').toBeDefined()
    expect(source!.platform).toBe('workday')
    expect(source!.companyName).toBe(COHESITY.companyName)
    expect(source!.boardToken).toBe(COHESITY.boardToken)
    expect(source!.careersUrl).toBe(COHESITY.careersUrl)
    expect(source!.workdayConfig).toEqual(COHESITY.workdayConfig)
    expect(source!.verifiedWorking).toBe(true)
  })

  it('keeps the new source ID unique across the full registry', () => {
    expect(findDuplicateSourceIds(EMPLOYER_SOURCE_REGISTRY)).toEqual([])
    const registryIds = EMPLOYER_SOURCE_REGISTRY.map(s => s.id)
    expect(registryIds.filter(id => id === COHESITY.id)).toEqual([COHESITY.id])
    expect(EMPLOYER_SOURCE_REGISTRY.filter(s => s.companyName === 'Cohesity')).toHaveLength(1)
  })

  it('resolves the source through the real registry and actual inventory record', () => {
    expect(canonicalInventory).toHaveLength(452)
    const record = canonicalInventory.find(c => c.canonicalName === COHESITY.companyName)
    expect(record, 'missing inventory record for Cohesity').toBeDefined()
    expect(record!.id).toBe(COHESITY.canonicalId)
    expect(record!.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(['Automated scanning enabled', 'Scan failed', 'Partial scan failure']).toContain(record!.scanningStatus)
    expect(record!.atsProvider).toBe(COHESITY.atsProvider)
    expect(record!.careersUrl).toBe(COHESITY.careersUrl)
    expect(record!.officialCareersUrl).toBe(COHESITY.careersUrl)
    expect(record!.missingReason).toBeNull()

    const attr = resolveScanAttribution(
      { sourceId: COHESITY.id, companyName: COHESITY.companyName } as CompanyScanResult,
      EMPLOYER_SOURCE_REGISTRY,
      canonicalInventory
    )
    expect(attr.kind).toBe('canonical')
    if (attr.kind === 'canonical') {
      expect(attr.company.canonicalName).toBe(COHESITY.companyName)
      expect(attr.company.id).toBe(COHESITY.canonicalId)
      expect(attr.source.id).toBe(COHESITY.id)
      expect(attr.source.platform).toBe(COHESITY.platform)
      expect(attr.source.boardToken).toBe(COHESITY.boardToken)
      expect(attr.source.workdayConfig).toEqual(COHESITY.workdayConfig)
    }
  })

  it('rejects an otherwise matching source when verifiedWorking is false', () => {
    const verified = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === COHESITY.id)!
    const unverified = { ...verified, verifiedWorking: false }
    const inventory = [canonicalInventory.find(c => c.id === COHESITY.canonicalId)!]
    const attr = resolveScanAttribution(
      { sourceId: unverified.id, companyName: unverified.companyName } as CompanyScanResult,
      [unverified],
      inventory
    )
    expect(attr.kind).toBe('unverified')
    if (attr.kind === 'unverified') {
      expect(attr.source.id).toBe(COHESITY.id)
      expect(attr.source.verifiedWorking).toBe(false)
    }
  })

  it('does not change unrelated inventory records', () => {
    const byName = new Map(canonicalInventory.map(c => [c.canonicalName, c]))

    const airbus = byName.get('Airbus')!
    expect(airbus.id).toBe('comp-airbus')
    expect(airbus.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(airbus.atsProvider).toBe('workday')

    const unity = byName.get('Unity')!
    expect(unity.id).toBe('comp-unity')
    expect(unity.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(unity.atsProvider).toBe('workday')

    for (const name of ['Qualcomm', 'Zepto', 'CleverTap', 'Applied Materials', 'Fi']) {
      const record = byName.get(name)
      expect(record, name).toBeDefined()
      expect(record!.integrationStatus).not.toBe('AUTOMATED_SUCCESS')
      expect(record!.scanningStatus).toBe('Manual careers link only')
    }

    expect(canonicalInventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'AUTOMATED_PARTIAL')).toHaveLength(103)
    expect(EMPLOYER_SOURCE_REGISTRY).toHaveLength(148)
  })

  it('keeps the source and public inventory JSON copies byte-identical', () => {
    const srcPath = path.resolve(__dirname, '../../data/canonicalCompanyInventory.json')
    const publicPath = path.resolve(__dirname, '../../../public/data/canonicalCompanyInventory.json')
    const srcBytes = fs.readFileSync(srcPath)
    const publicBytes = fs.readFileSync(publicPath)
    expect(srcBytes.equals(publicBytes)).toBe(true)
  })
})
