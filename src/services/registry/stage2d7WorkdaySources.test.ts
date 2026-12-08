import { describe, expect, it } from 'vitest'
import { EMPLOYER_SOURCE_REGISTRY, findDuplicateSourceIds } from './sourceRegistry'
import { resolveScanAttribution } from './companyCoverage'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'

const canonicalInventory = canonicalInventoryData as CanonicalCompanyRecord[]

const AIRBUS = {
  id: 'src-workday-airbus',
  companyName: 'Airbus',
  canonicalId: 'comp-airbus',
  platform: 'workday' as const,
  boardToken: 'ag:wd3:Airbus',
  careersUrl: 'https://www.airbus.com/en/careers',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'ag', host: 'wd3', site: 'Airbus' },
}

const IQVIA = {
  id: 'src-workday-iqvia',
  companyName: 'IQVIA',
  canonicalId: 'comp-iqvia',
  platform: 'workday' as const,
  boardToken: 'iqvia:wd1:IQVIA',
  careersUrl: 'https://jobs.iqvia.com/',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'iqvia', host: 'wd1', site: 'IQVIA' },
}

const PHILIPS = {
  id: 'src-workday-philips',
  companyName: 'Philips',
  canonicalId: 'comp-philips',
  platform: 'workday' as const,
  boardToken: 'philips:wd3:jobs-and-careers',
  careersUrl: 'https://www.careers.philips.com/',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'philips', host: 'wd3', site: 'jobs-and-careers' },
}

const EXPECTED = [AIRBUS, IQVIA, PHILIPS]

describe('Stage 2D.7.1 — Airbus, IQVIA and Philips Workday sources', () => {
  it('adds the exact Airbus, IQVIA and Philips Workday configurations', () => {
    for (const exp of EXPECTED) {
      const source = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === exp.id)
      expect(source, `missing ${exp.companyName} source`).toBeDefined()
      expect(source!.platform).toBe('workday')
      expect(source!.companyName).toBe(exp.companyName)
      expect(source!.boardToken).toBe(exp.boardToken)
      expect(source!.careersUrl).toBe(exp.careersUrl)
      expect(source!.workdayConfig).toEqual(exp.workdayConfig)
      expect(source!.verifiedWorking).toBe(true)
    }
  })

  it('keeps the new source IDs unique across the full registry', () => {
    expect(findDuplicateSourceIds(EMPLOYER_SOURCE_REGISTRY)).toEqual([])
    const registryIds = EMPLOYER_SOURCE_REGISTRY.map(s => s.id)
    for (const exp of EXPECTED) {
      expect(registryIds.filter(id => id === exp.id)).toEqual([exp.id])
    }
    expect(new Set([AIRBUS.boardToken, IQVIA.boardToken, PHILIPS.boardToken]).size).toBe(3)
  })

  it('resolves each source through the real registry and actual inventory records', () => {
    expect(canonicalInventory).toHaveLength(452)
    for (const exp of EXPECTED) {
      const record = canonicalInventory.find(c => c.canonicalName === exp.companyName)
      expect(record, `missing inventory record for ${exp.companyName}`).toBeDefined()
      expect(record!.id).toBe(exp.canonicalId)
      expect(record!.integrationStatus).toBe('AUTOMATED_SUCCESS')
      expect(['Automated scanning enabled', 'Scan failed', 'Partial scan failure']).toContain(record!.scanningStatus)
      expect(record!.atsProvider).toBe(exp.atsProvider)
      expect(record!.careersUrl).toBe(exp.careersUrl)
      expect(record!.officialCareersUrl).toBe(exp.careersUrl)
      expect(record!.missingReason).toBeNull()

      const attr = resolveScanAttribution(
        { sourceId: exp.id, companyName: exp.companyName } as CompanyScanResult,
        EMPLOYER_SOURCE_REGISTRY,
        canonicalInventory
      )
      expect(attr.kind).toBe('canonical')
      if (attr.kind === 'canonical') {
        expect(attr.company.canonicalName).toBe(exp.companyName)
        expect(attr.company.id).toBe(exp.canonicalId)
        expect(attr.source.id).toBe(exp.id)
        expect(attr.source.platform).toBe(exp.platform)
        expect(attr.source.boardToken).toBe(exp.boardToken)
        expect(attr.source.workdayConfig).toEqual(exp.workdayConfig)
      }
    }
  })

  it('rejects an otherwise matching source when verifiedWorking is false', () => {
    for (const exp of EXPECTED) {
      const verified = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === exp.id)!
      const unverified = { ...verified, verifiedWorking: false }
      const inventory = [canonicalInventory.find(c => c.id === exp.canonicalId)!]
      const attr = resolveScanAttribution(
        { sourceId: unverified.id, companyName: unverified.companyName } as CompanyScanResult,
        [unverified],
        inventory
      )
      expect(attr.kind).toBe('unverified')
      if (attr.kind === 'unverified') {
        expect(attr.source.id).toBe(exp.id)
        expect(attr.source.verifiedWorking).toBe(false)
      }
    }
  })

  it('does not change unrelated inventory records', () => {
    const byName = new Map(canonicalInventory.map(c => [c.canonicalName, c]))

    const unity = byName.get('Unity')!
    expect(unity.id).toBe('comp-unity')
    expect(unity.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(unity.atsProvider).toBe('workday')

    const razorpay = byName.get('Razorpay')!
    expect(razorpay.id).toBe('comp-razorpay')
    expect(razorpay.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(razorpay.atsProvider).toBe('greenhouse')

    for (const name of ['Qualcomm', 'Zepto', 'CleverTap', 'Applied Materials', 'Fi']) {
      const record = byName.get(name)
      expect(record, name).toBeDefined()
      expect(record!.integrationStatus).not.toBe('AUTOMATED_SUCCESS')
      expect(record!.scanningStatus).toBe('Manual careers link only')
    }

    expect(canonicalInventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'AUTOMATED_PARTIAL')).toHaveLength(103)
  })
})
