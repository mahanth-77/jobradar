import { describe, expect, it } from 'vitest'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import type { EmployerSourceDefinition } from './sourceRegistry'
import { evaluateCompanyCoverage } from './companyCoverage'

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
    const result = evaluateCompanyCoverage([company()], [source()], [{
      sourceId: 'src-alpha',
      companyName: 'Alpha',
      platform: 'greenhouse',
      itemsProcessed: 0,
      relevantSWECount: 0,
      strictlyEligibleCount: 0,
      outcome: 'failed',
      durationMs: 1,
      error: 'HTTP 429',
      lastSuccessfulScan: null,
    }])
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.automatedFailures).toBe(1)
    expect(result.directoryHealth.nonSuccessfulAutomatedSources[0].reason).toBe('HTTP 429')
  })

  it('keeps configured supplemental connectors visible but out of canonical coverage', () => {
    const result = evaluateCompanyCoverage([company()], [source(), source({ id: 'src-extra', companyName: 'Extra' })], [])
    expect(result.errors).toEqual([])
    expect(result.directoryHealth.supplementalAutomatedSources).toBe(1)
  })
})
