import { describe, expect, it } from 'vitest'
import { EMPLOYER_SOURCE_REGISTRY, findDuplicateSourceIds } from './sourceRegistry'
import { resolveScanAttribution } from './companyCoverage'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'

const canonicalInventory = canonicalInventoryData as CanonicalCompanyRecord[]

const RAZORPAY = {
  id: 'src-gh-razorpay',
  companyName: 'Razorpay',
  canonicalId: 'comp-razorpay',
  platform: 'greenhouse' as const,
  boardToken: 'razorpaysoftwareprivatelimited',
  careersUrl: 'https://razorpay.com/careers/',
  atsProvider: 'greenhouse',
}

const UNITY = {
  id: 'src-workday-unity',
  companyName: 'Unity',
  canonicalId: 'comp-unity',
  platform: 'workday' as const,
  boardToken: 'unitytech:wd1:Unity',
  careersUrl: 'https://unity.com/careers',
  atsProvider: 'workday',
  workdayConfig: { tenant: 'unitytech', host: 'wd1', site: 'Unity' },
}

const EXPECTED = [RAZORPAY, UNITY]

describe('Stage 2D.6 — Razorpay Greenhouse and Unity Workday sources', () => {
  it('adds the exact Razorpay and Unity source configurations', () => {
    const razorpay = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === RAZORPAY.id)
    expect(razorpay, 'missing Razorpay source').toBeDefined()
    expect(razorpay!.platform).toBe('greenhouse')
    expect(razorpay!.companyName).toBe('Razorpay')
    expect(razorpay!.boardToken).toBe('razorpaysoftwareprivatelimited')
    expect(razorpay!.careersUrl).toBe('https://razorpay.com/careers/')
    expect(razorpay!.workdayConfig).toBeUndefined()
    expect(razorpay!.verifiedWorking).toBe(true)

    const unity = EMPLOYER_SOURCE_REGISTRY.find(s => s.id === UNITY.id)
    expect(unity, 'missing Unity source').toBeDefined()
    expect(unity!.platform).toBe('workday')
    expect(unity!.companyName).toBe('Unity')
    expect(unity!.boardToken).toBe('unitytech:wd1:Unity')
    expect(unity!.careersUrl).toBe('https://unity.com/careers')
    expect(unity!.workdayConfig).toEqual({ tenant: 'unitytech', host: 'wd1', site: 'Unity' })
    expect(unity!.verifiedWorking).toBe(true)
  })

  it('keeps the new source IDs unique across the full registry', () => {
    expect(findDuplicateSourceIds(EMPLOYER_SOURCE_REGISTRY)).toEqual([])
    const registryIds = EMPLOYER_SOURCE_REGISTRY.map(s => s.id)
    for (const exp of EXPECTED) {
      expect(registryIds.filter(id => id === exp.id)).toEqual([exp.id])
    }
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
      }
    }

    const unity = canonicalInventory.find(c => c.canonicalName === 'Unity')!
    const unityAttr = resolveScanAttribution(
      { sourceId: UNITY.id, companyName: 'Unity' } as CompanyScanResult,
      EMPLOYER_SOURCE_REGISTRY,
      canonicalInventory
    )
    expect(unityAttr.kind).toBe('canonical')
    if (unityAttr.kind === 'canonical') {
      expect(unityAttr.company.id).toBe(unity.id)
      expect(unityAttr.source.workdayConfig).toEqual(UNITY.workdayConfig)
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

    const postman = byName.get('Postman')!
    expect(postman.id).toBe('comp-postman')
    expect(postman.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(postman.atsProvider).toBe('workday')
    expect(postman.careersUrl).toBe('https://www.postman.com/company/careers/open-positions/')

    const browserstack = byName.get('BrowserStack')!
    expect(browserstack.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(browserstack.atsProvider).toBe('workday')

    const f5 = byName.get('F5')!
    expect(f5.integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(f5.atsProvider).toBe('workday')

    for (const name of ['Qualcomm', 'Zepto', 'CleverTap', 'Applied Materials', 'Fi']) {
      const record = byName.get(name)
      expect(record, name).toBeDefined()
      expect(record!.integrationStatus).not.toBe('AUTOMATED_SUCCESS')
      expect(record!.scanningStatus).toBe('Manual careers link only')
    }

    expect(canonicalInventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'AUTOMATED_PARTIAL')).toHaveLength(102)
  })
})
