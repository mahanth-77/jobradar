import { describe, expect, it } from 'vitest'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import canonicalInventory from '../../data/canonicalCompanyInventory.json'
import type { CompanyScanResult } from '../connectors/discoveryEngine'
import type { EmployerSourceDefinition } from './sourceRegistry'
import { evaluateCompanyCoverage, applyScanMetricsToInventory, resolveScanAttribution } from './companyCoverage'
import { EMPLOYER_SOURCE_REGISTRY, assertUniqueSourceIds, findDuplicateSourceIds } from './sourceRegistry'

const company = (overrides: Partial<CanonicalCompanyRecord> = {}): CanonicalCompanyRecord => ({
  id: 'company-alpha',
  canonicalName: 'Alpha',
  aliases: [],
  directorySections: ['A'],
  directoryCategories: ['Test'],
  originalNames: [],
  officialWebsiteUrl: 'https://alpha.example',
  officialCareersUrl: 'https://alpha.example/careers',
  careersUrl: 'https://alpha.example/careers',
  companyVerificationStatus: 'Company verified',
  careersVerificationStatus: 'Careers page verified',
  scanningStatus: 'Automated scanning enabled',
  verificationEvidence: 'Test fixture',
  atsProvider: 'Greenhouse',
  integrationStatus: 'AUTOMATED_SUCCESS',
  lastSuccessfulScan: null,
  lastSuccessfulVerification: null,
  rawPostings: 0,
  relevantSWEPostings: 0,
  strictlyEligiblePostings: 0,
  lastScanError: null,
  ...overrides,
})

const source = (overrides: Partial<EmployerSourceDefinition> = {}): EmployerSourceDefinition => ({
  id: 'src-alpha',
  companyName: 'Alpha',
  platform: 'greenhouse',
  boardToken: 'alpha',
  careersUrl: 'https://alpha.example/careers',
  headquarters: 'India',
  country: 'India',
  category: 'indian_tech',
  hiringInIndia: true,
  remoteFriendly: false,
  verifiedWorking: true,
  notes: 'Test source',
  tier: 1,
  ...overrides,
})

const scan = (overrides: Partial<CompanyScanResult> = {}): CompanyScanResult => ({
  sourceId: 'src-alpha',
  companyName: 'Alpha',
  platform: 'greenhouse',
  itemsProcessed: 1,
  relevantSWECount: 1,
  strictlyEligibleCount: 1,
  outcome: 'success',
  durationMs: 1,
  lastSuccessfulScan: '2026-11-23T00:00:00.000Z',
  ...overrides,
})

describe('evaluateCompanyCoverage', () => {
  it('requires a connector for every automated directory company', () => {
    const result = evaluateCompanyCoverage([company()], [])
    expect(result.errors).toContain('Automated directory company has no registered connector: Alpha')
  })

  it('allows a link-only company with its canonical careers URL', () => {
    const result = evaluateCompanyCoverage([
      company({
        integrationStatus: 'CAREERS_LINK_ONLY',
        scanningStatus: 'Manual careers link only',
      }),
    ], [])
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.careersLinkOnly).toBe(1)
  })

  it('reports partial and failed automated scans with their reasons', () => {
    const result = evaluateCompanyCoverage([company()], [source()], [scan({
      outcome: 'failed',
      error: 'HTTP 429',
      lastSuccessfulScan: null,
    })])
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.automatedFailures).toBe(1)
    expect(result.directoryHealth.nonSuccessfulAutomatedSources[0].reason).toBe('HTTP 429')
    expect(result.directoryHealth.nonSuccessfulAutomatedSources[0].companyName).toBe('Alpha')
  })

  it('keeps configured supplemental connectors visible but out of canonical coverage', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source(), source({ id: 'src-extra', companyName: 'Extra' })],
      [scan({ sourceId: 'src-extra', companyName: 'Extra (GREENHOUSE)' })]
    )
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.supplementalAutomatedSources).toBe(1)
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('attributes a platform-suffixed display name via the registered source ID', () => {
    const result = evaluateCompanyCoverage(
      [company({ canonicalName: 'Bank of America', originalNames: ['Bank of America'] })],
      [source({ id: 'src-wd-bank-of-america', companyName: 'Bank of America', platform: 'workday' })],
      [scan({
        sourceId: 'src-wd-bank-of-america',
        companyName: 'Bank of America (WORKDAY)',
        platform: 'workday',
      })]
    )
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.automatedSuccesses).toBe(1)
  })

  it('resolves a valid source ID to its canonical company even when the display name is unrelated', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source()],
      [scan({ companyName: 'Totally Different Display Name' })]
    )
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.automatedSuccesses).toBe(1)
  })

  it('rejects an unknown source ID even when the display name matches a canonical company', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source()],
      [scan({ sourceId: 'src-not-registered', companyName: 'Alpha' })]
    )
    expect(result.errors).toContain(
      'Scan result has an unknown source ID and cannot be attributed: Alpha (src-not-registered)'
    )
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('rejects a missing source ID', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source()],
      [scan({ sourceId: '', companyName: 'Alpha' })]
    )
    expect(result.errors).toContain(
      'Scan result is missing a source ID and cannot be attributed: Alpha'
    )
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('does not credit a source mapped to a non-canonical company', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source(), source({ id: 'src-outside', companyName: 'Outside Inc' })],
      [scan({ sourceId: 'src-outside', companyName: 'Outside Inc (LEVER)' })]
    )
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.supplementalAutomatedSources).toBe(1)
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('does not attribute a genuine company-name mismatch when the source ID maps elsewhere', () => {
    const beta = company({
      id: 'company-beta',
      canonicalName: 'Beta',
      originalNames: ['Beta'],
      integrationStatus: 'AUTOMATED_SUCCESS',
    })
    const result = evaluateCompanyCoverage(
      [company(), beta],
      [
        source(),
        source({ id: 'src-beta', companyName: 'Beta', platform: 'lever' }),
      ],
      [scan({
        sourceId: 'src-beta',
        companyName: 'Alpha',
        platform: 'lever',
      })]
    )
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.automatedSuccesses).toBe(1)
    expect(result.directoryHealth.nonSuccessfulAutomatedSources).toEqual([])
  })

  it.each([
    { ids: [], error: 'Missing source scan result: src-alpha' },
    { ids: ['src-alpha', 'src-alpha'], error: 'Duplicate source scan result: src-alpha' },
    { ids: ['src-alpha', 'src-supplemental'], error: 'Unexpected source scan result: src-supplemental' },
  ])('rejects full-scan accounting with $error', ({ ids, error }) => {
    const registry = [source(), source({ id: 'src-supplemental', companyName: 'Supplemental' })]
    const results = ids.map(sourceId => scan({ sourceId }))
    const result = evaluateCompanyCoverage([company()], registry, results, ['src-alpha'])

    expect(result.errors).toContain(error)
  })

  it('accepts one result per expected source and keeps supplemental and directory counts separate', () => {
    const registry = [source(), source({ id: 'src-supplemental', companyName: 'Supplemental' })]
    const inventory = [company(), company({
      id: 'company-blocked',
      canonicalName: 'Blocked',
      integrationStatus: 'BLOCKED_OR_RESTRICTED',
    })]
    const results = [scan(), scan({ sourceId: 'src-supplemental', outcome: 'failed' })]
    const result = evaluateCompanyCoverage(inventory, registry, results, ['src-alpha', 'src-supplemental'])

    expect(result.errors).toEqual([])
    expect(result.directoryHealth).toMatchObject({
      totalCanonicalCompanies: 2,
      automatedCompanies: 1,
      automatedSuccesses: 1,
      automatedPartialFailures: 0,
      automatedFailures: 0,
      blockedOrRestricted: 1,
      supplementalAutomatedSources: 1,
    })
  })

  it('accepts empty scan results when automated companies have registered connectors', () => {
    const result = evaluateCompanyCoverage([company()], [source()], [])
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
    expect(result.directoryHealth.automatedFailures).toBe(0)
  })

  it('attributes multiple platforms registered for the same canonical company', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [
        source({ id: 'src-alpha-gh', platform: 'greenhouse' }),
        source({ id: 'src-alpha-wd', platform: 'workday', companyName: 'Alpha' }),
      ],
      [
        scan({ sourceId: 'src-alpha-gh', companyName: 'Alpha (GREENHOUSE)', platform: 'greenhouse' }),
        scan({ sourceId: 'src-alpha-wd', companyName: 'Alpha (WORKDAY)', platform: 'workday' }),
      ]
    )
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.automatedSuccesses).toBe(2)
  })

  it('still rejects a scan from a non-automated canonical company', () => {
    const result = evaluateCompanyCoverage(
      [company({ integrationStatus: 'CAREERS_LINK_ONLY', scanningStatus: 'Manual careers link only' })],
      [source()],
      [scan()]
    )
    expect(result.errors).toContain('Non-automated directory company produced an automated scan: Alpha')
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('does not let a similar display name attribute an unregistered source', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source()],
      [scan({ sourceId: 'src-lookalike', companyName: 'Alpha (WORKDAY)' })]
    )
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('unknown source ID')
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('rejects a whitespace-only source ID', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source()],
      [scan({ sourceId: '   ', companyName: 'Alpha' })]
    )
    expect(result.errors).toContain(
      'Scan result is missing a source ID and cannot be attributed: Alpha'
    )
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('does not credit an unverified source that matches a canonical company', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source({ verifiedWorking: false })],
      [scan({ companyName: 'Alpha (WORKDAY)' })]
    )
    expect(result.errors).toContain(
      'Scan result from an unverified source cannot be attributed to canonical coverage: Alpha (src-alpha)'
    )
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
    expect(result.directoryHealth.supplementalAutomatedSources).toBe(0)
  })

  it('does not treat an unverified non-canonical source as a verified supplemental source', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [source(), source({ id: 'src-unverified-extra', companyName: 'Extra', verifiedWorking: false })],
      [scan({ sourceId: 'src-unverified-extra', companyName: 'Extra (LEVER)' })]
    )
    expect(result.errors).toContain(
      'Scan result from an unverified source cannot be attributed to canonical coverage: Extra (src-unverified-extra)'
    )
    expect(result.directoryHealth.supplementalAutomatedSources).toBe(0)
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('rejects conflicting duplicate source IDs instead of choosing one definition', () => {
    const result = evaluateCompanyCoverage(
      [company()],
      [
        source({ companyName: 'Alpha' }),
        source({ companyName: 'Other Co' }),
      ],
      [scan({ companyName: 'Alpha (GREENHOUSE)' })]
    )
    expect(result.errors).toContain('Conflicting duplicate source ID in registry: src-alpha')
    expect(result.errors.some(error => error.includes('conflicting duplicate source ID'))).toBe(true)
    expect(result.directoryHealth.automatedSuccesses).toBe(0)
  })

  it('keeps Browserbase supplemental until it is deliberately added to the canonical directory', () => {
    const attribution = resolveScanAttribution(
      scan({ sourceId: 'src-ashby-browserbase', companyName: 'Browserbase' }),
      EMPLOYER_SOURCE_REGISTRY,
      canonicalInventory as unknown as CanonicalCompanyRecord[]
    )
    expect(canonicalInventory).toHaveLength(452)
    expect(EMPLOYER_SOURCE_REGISTRY.find(entry => entry.id === 'src-ashby-browserbase')?.verifiedWorking).toBe(true)
    expect(attribution.kind).toBe('supplemental')
  })

  it('keeps the live registry unique and verified sources representable', () => {
    expect(EMPLOYER_SOURCE_REGISTRY).toHaveLength(149)
    expect(findDuplicateSourceIds(EMPLOYER_SOURCE_REGISTRY)).toEqual([])
    expect(() => assertUniqueSourceIds(EMPLOYER_SOURCE_REGISTRY)).not.toThrow()
    expect(EMPLOYER_SOURCE_REGISTRY.some(entry => entry.id === 'src-gh-thoughtworks' && !entry.verifiedWorking)).toBe(true)
    expect(EMPLOYER_SOURCE_REGISTRY.filter(entry => entry.id !== 'src-gh-thoughtworks').every(entry => entry.verifiedWorking)).toBe(true)
  })

  it('updates canonical metrics from a platform-suffixed display name via source ID', () => {
    const updated = applyScanMetricsToInventory(
      [company({ canonicalName: 'Bank of America', originalNames: ['Bank of America'], rawPostings: 0 })],
      [source({ id: 'src-wd-bank-of-america', companyName: 'Bank of America', platform: 'workday' })],
      [scan({
        sourceId: 'src-wd-bank-of-america',
        companyName: 'Bank of America (WORKDAY)',
        platform: 'official_api',
        atsPlatform: 'workday',
        itemsProcessed: 12,
        relevantSWECount: 4,
        strictlyEligibleCount: 2,
      })],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].rawPostings).toBe(12)
    expect(updated[0].relevantSWEPostings).toBe(4)
    expect(updated[0].strictlyEligiblePostings).toBe(2)
    expect(updated[0].lastSuccessfulScan).toBe('2026-11-23T12:00:00.000Z')
    expect(updated[0].scanningStatus).toBe('Automated scanning enabled')
  })

  it('does not let unknown or supplemental sources update canonical metrics', () => {
    const inventory = [company({ rawPostings: 3, relevantSWEPostings: 2, strictlyEligiblePostings: 1 })]
    const updated = applyScanMetricsToInventory(
      inventory,
      [source(), source({ id: 'src-extra', companyName: 'Extra' })],
      [
        scan({ sourceId: 'src-not-registered', companyName: 'Alpha', itemsProcessed: 99 }),
        scan({ sourceId: 'src-extra', companyName: 'Alpha (GREENHOUSE)', itemsProcessed: 88 }),
      ],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].rawPostings).toBe(3)
    expect(updated[0].relevantSWEPostings).toBe(2)
    expect(updated[0].strictlyEligiblePostings).toBe(1)
    expect(updated[0].lastSuccessfulScan).toBeNull()
  })

  it('records a successful scan with new counts as AUTOMATED_SUCCESS', () => {
    const updated = applyScanMetricsToInventory(
      [company({ rawPostings: 1, relevantSWEPostings: 1, strictlyEligiblePostings: 0, lastSuccessfulScan: '2026-11-01T00:00:00.000Z' })],
      [source()],
      [scan({ itemsProcessed: 9, relevantSWECount: 5, strictlyEligibleCount: 3 })],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(updated[0].scanningStatus).toBe('Automated scanning enabled')
    expect(updated[0].rawPostings).toBe(9)
    expect(updated[0].relevantSWEPostings).toBe(5)
    expect(updated[0].strictlyEligiblePostings).toBe(3)
    expect(updated[0].lastSuccessfulScan).toBe('2026-11-23T12:00:00.000Z')
    expect(updated[0].lastScanError).toBeNull()
  })

  it('records a genuine zero-result successful scan without treating it as a failure', () => {
    const updated = applyScanMetricsToInventory(
      [company({ rawPostings: 4, relevantSWEPostings: 2, strictlyEligiblePostings: 1, lastSuccessfulScan: '2026-11-01T00:00:00.000Z' })],
      [source()],
      [scan({ itemsProcessed: 0, relevantSWECount: 0, strictlyEligibleCount: 0, outcome: 'success' })],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(updated[0].scanningStatus).toBe('Automated scanning enabled')
    expect(updated[0].rawPostings).toBe(0)
    expect(updated[0].relevantSWEPostings).toBe(0)
    expect(updated[0].strictlyEligiblePostings).toBe(0)
    expect(updated[0].lastSuccessfulScan).toBe('2026-11-23T12:00:00.000Z')
    expect(updated[0].lastScanError).toBeNull()
  })

  it('records partial_failure as AUTOMATED_PARTIAL and preserves existing counts', () => {
    const updated = applyScanMetricsToInventory(
      [company({
        rawPostings: 10,
        relevantSWEPostings: 6,
        strictlyEligiblePostings: 2,
        lastSuccessfulScan: '2026-11-01T00:00:00.000Z',
        integrationStatus: 'AUTOMATED_SUCCESS',
      })],
      [source()],
      [scan({
        outcome: 'partial_failure',
        error: 'pagination stopped after HTTP 429',
        itemsProcessed: 2,
        relevantSWECount: 1,
        strictlyEligibleCount: 1,
      })],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].integrationStatus).toBe('AUTOMATED_PARTIAL')
    expect(updated[0].scanningStatus).toBe('Partial scan failure')
    expect(updated[0].rawPostings).toBe(10)
    expect(updated[0].relevantSWEPostings).toBe(6)
    expect(updated[0].strictlyEligiblePostings).toBe(2)
    expect(updated[0].lastSuccessfulScan).toBe('2026-11-01T00:00:00.000Z')
    expect(updated[0].lastScanError).toBe('pagination stopped after HTTP 429')
  })

  it('records partial_failure without previous counts without inventing completeness', () => {
    const updated = applyScanMetricsToInventory(
      [company({ rawPostings: 0, relevantSWEPostings: 0, strictlyEligiblePostings: 0, lastSuccessfulScan: null })],
      [source()],
      [scan({
        outcome: 'partial_failure',
        error: 'truncated page',
        itemsProcessed: 3,
        relevantSWECount: 2,
        strictlyEligibleCount: 1,
      })],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].integrationStatus).toBe('AUTOMATED_PARTIAL')
    expect(updated[0].scanningStatus).toBe('Partial scan failure')
    expect(updated[0].rawPostings).toBe(0)
    expect(updated[0].relevantSWEPostings).toBe(0)
    expect(updated[0].strictlyEligiblePostings).toBe(0)
    expect(updated[0].lastSuccessfulScan).toBeNull()
    expect(updated[0].lastScanError).toBe('truncated page')
  })

  it('preserves last-known-good counts after a full failure', () => {
    const updated = applyScanMetricsToInventory(
      [company({
        rawPostings: 7,
        relevantSWEPostings: 4,
        strictlyEligiblePostings: 2,
        lastSuccessfulScan: '2026-11-01T00:00:00.000Z',
        integrationStatus: 'AUTOMATED_SUCCESS',
      })],
      [source()],
      [scan({ outcome: 'failed', error: 'Connection reset', itemsProcessed: 0, relevantSWECount: 0, strictlyEligibleCount: 0 })],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(updated[0].scanningStatus).toBe('Scan failed')
    expect(updated[0].rawPostings).toBe(7)
    expect(updated[0].relevantSWEPostings).toBe(4)
    expect(updated[0].strictlyEligiblePostings).toBe(2)
    expect(updated[0].lastSuccessfulScan).toBe('2026-11-01T00:00:00.000Z')
    expect(updated[0].lastScanError).toBe('Connection reset')
  })

  it('records a full failure without previous counts without marking success', () => {
    const updated = applyScanMetricsToInventory(
      [company({ rawPostings: 0, relevantSWEPostings: 0, strictlyEligiblePostings: 0, lastSuccessfulScan: null })],
      [source()],
      [scan({ outcome: 'failed', error: 'HTTP 500', itemsProcessed: 0 })],
      '2026-11-23T12:00:00.000Z'
    )
    expect(updated[0].integrationStatus).toBe('AUTOMATED_SUCCESS')
    expect(updated[0].scanningStatus).toBe('Scan failed')
    expect(updated[0].rawPostings).toBe(0)
    expect(updated[0].lastSuccessfulScan).toBeNull()
    expect(updated[0].lastScanError).toBe('HTTP 500')
  })
})
