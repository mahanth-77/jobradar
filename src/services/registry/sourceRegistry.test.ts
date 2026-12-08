import { describe, it, expect, vi } from 'vitest'
import canonicalInventory from '../../data/canonicalCompanyInventory.json'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import { resolveScanAttribution } from './companyCoverage'
import {
  EMPLOYER_SOURCE_REGISTRY,
  convertDefToJobSource,
  createConnectorForSource,
  validateCandidateSource,
} from './sourceRegistry'

describe('Employer Source Registry & Automated Discovery', () => {
  it('contains a broad, multi-company registry covering 40+ hiring employers', () => {
    expect(EMPLOYER_SOURCE_REGISTRY.length).toBeGreaterThanOrEqual(40)
  })

  it('uses verified current ATS metadata for Browserbase and quarantines the stale Thoughtworks board', () => {
    const browserbase = EMPLOYER_SOURCE_REGISTRY.find(r => r.id === 'src-ashby-browserbase')!
    expect(browserbase.platform).toBe('greenhouse')
    expect(browserbase.boardToken).toBe('browserbaseinc')
    expect(browserbase.remoteFriendly).toBe(false)

    const thoughtworks = EMPLOYER_SOURCE_REGISTRY.find(r => r.id === 'src-gh-thoughtworks')!
    expect(thoughtworks.verifiedWorking).toBe(false)
  })

  it('scans Zynga through its verified Greenhouse board and attributes jobs to the canonical company', async () => {
    const zynga = EMPLOYER_SOURCE_REGISTRY.find(source => source.id === 'src-gh-zynga')!
    expect(zynga).toMatchObject({
      companyName: 'Zynga',
      platform: 'greenhouse',
      boardToken: 'zyngacareers',
      verifiedWorking: true,
    })
    const applicationUrl = 'https://job-boards.greenhouse.io/zyngacareers/jobs/6241750004'
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      jobs: [{
        id: 6241750004,
        title: 'Senior Software Engineer II',
        absolute_url: applicationUrl,
        location: { name: 'Bengaluru, India' },
        content: 'Build and maintain production software systems.',
      }],
      meta: { total: 1 },
    }))

    const connector = createConnectorForSource(zynga, mockFetch)
    const result = await connector.fetchListings()
    expect(mockFetch).toHaveBeenCalledWith(
      'https://boards-api.greenhouse.io/v1/boards/zyngacareers/jobs?content=true',
      expect.objectContaining({ cache: 'no-store' })
    )
    expect(result.errors).toEqual([])
    expect(result.freshListingSourceId).toBe(zynga.id)
    expect(result.validListings).toMatchObject([{
      sourceId: zynga.id,
      sourceJobId: '6241750004',
      employerApplyUrl: applicationUrl + '#app',
    }])
    expect(resolveScanAttribution(
      {
        sourceId: result.sourceId,
        companyName: connector.sourceInfo.name,
        platform: connector.sourceInfo.type,
        atsPlatform: zynga.platform,
        outcome: 'success',
        itemsProcessed: result.itemsProcessed,
        relevantSWECount: result.validListings.length,
        strictlyEligibleCount: 0,
        durationMs: result.durationMs,
        lastSuccessfulScan: null,
      },
      EMPLOYER_SOURCE_REGISTRY,
      canonicalInventory as CanonicalCompanyRecord[]
    )).toMatchObject({
      kind: 'canonical',
      company: { id: 'comp-zynga', atsProvider: 'greenhouse', scanningStatus: 'Automated scanning enabled' },
    })
  })

  it('limits Sony Workday source metadata to its verified Europe board', () => {
    const sony = EMPLOYER_SOURCE_REGISTRY.find(r => r.id === 'src-wd-sony')!
    expect(sony.boardToken).toBe('sonyglobal:wd1:Sony_Europe_Careers')
    expect(sony.country).toBe('Japan')
    expect(sony.hiringInIndia).toBe(true)
  })

  it('validates that every employer has valid platform, tokens, and non-empty metadata', () => {
    const validPlatforms = new Set(['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workday'])
    const seenIds = new Set<string>()

    for (const def of EMPLOYER_SOURCE_REGISTRY) {
      expect(def.id).toBeTruthy()
      expect(seenIds.has(def.id)).toBe(false)
      seenIds.add(def.id)

      expect(def.companyName).toBeTruthy()
      expect(validPlatforms.has(def.platform)).toBe(true)
      expect(def.boardToken).toBeTruthy()
      expect(def.careersUrl.startsWith('http')).toBe(true)
      expect(def.headquarters).toBeTruthy()
      expect(def.country).toBeTruthy()
      expect(typeof def.hiringInIndia).toBe('boolean')
      expect(typeof def.remoteFriendly).toBe('boolean')
    }
  })

  it('covers Indian tech companies and global leaders with India engineering teams', () => {
    const indiaHiring = EMPLOYER_SOURCE_REGISTRY.filter(r => r.hiringInIndia)
    expect(indiaHiring.length).toBeGreaterThanOrEqual(5)

    const companyNames = EMPLOYER_SOURCE_REGISTRY.map(r => r.companyName)
    expect(companyNames).toContain('InMobi')
    expect(companyNames).toContain('Groww')
    expect(companyNames).toContain('CRED')
    expect(companyNames).toContain('Canonical')
    expect(companyNames).toContain('GitLab')
    expect(companyNames).toContain('NVIDIA')
    expect(companyNames).toContain('Adobe')
  })

  it('converts registry definition to JobSource with legitimate public endpoints', () => {
    const inmobi = EMPLOYER_SOURCE_REGISTRY.find(r => r.companyName === 'InMobi')!
    const jobSource = convertDefToJobSource(inmobi)

    expect(jobSource.id).toBe(inmobi.id)
    expect(jobSource.name).toContain('InMobi')
    expect(jobSource.baseUrl).toContain('greenhouse.io')
    expect(jobSource.isPermitted).toBe(true)
    expect(jobSource.requiresAuth).toBe(false)
  })

  it('instantiates appropriate connector based on ATS platform', () => {
    const ghDef = EMPLOYER_SOURCE_REGISTRY.find(r => r.platform === 'greenhouse')!
    const leverDef = EMPLOYER_SOURCE_REGISTRY.find(r => r.platform === 'lever')!
    const ashbyDef = EMPLOYER_SOURCE_REGISTRY.find(r => r.platform === 'ashby')!
    const srDef = EMPLOYER_SOURCE_REGISTRY.find(r => r.platform === 'smartrecruiters')!
    const wdDef = EMPLOYER_SOURCE_REGISTRY.find(r => r.platform === 'workday')!

    const ghConnector = createConnectorForSource(ghDef)
    const leverConnector = createConnectorForSource(leverDef)
    const ashbyConnector = createConnectorForSource(ashbyDef)
    const srConnector = createConnectorForSource(srDef)
    const wdConnector = createConnectorForSource(wdDef)

    expect(ghConnector.sourceInfo.id).toBe(ghDef.id)
    expect(leverConnector.sourceInfo.id).toBe(leverDef.id)
    expect(ashbyConnector.sourceInfo.id).toBe(ashbyDef.id)
    expect(srConnector.sourceInfo.id).toBe(srDef.id)
    expect(wdConnector.sourceInfo.id).toBe(wdDef.id)
  })

  it('validates candidate ATS board tokens live with simulated responses', async () => {
    const mockGhFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ jobs: [{ id: 101, title: 'Software Engineer' }] }),
    })

    const ghResult = await validateCandidateSource('greenhouse', 'canonical', mockGhFetch as any)
    expect(ghResult.isValid).toBe(true)
    expect(ghResult.jobCount).toBe(1)

    const mock404Fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    })

    const invalidResult = await validateCandidateSource('lever', 'non-existent-company-xyz', mock404Fetch as any)
    expect(invalidResult.isValid).toBe(false)
    expect(invalidResult.error).toContain('HTTP 404')
  })
})
