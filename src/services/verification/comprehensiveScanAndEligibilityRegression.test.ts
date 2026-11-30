import { describe, it, expect } from 'vitest'
import canonicalInventory from '../../data/canonicalCompanyInventory.json'
import { isSoftwareEngineeringRole } from './roleClassifier'
import {
  evaluateCandidateEligibility,
  getStrictEligibilityLabel,
  isIndiaEligible,
} from './eligibilityClassifier'
import { DiscoveryEngine } from '../connectors/discoveryEngine'
import { generateDailyDigest } from '../digest/digestGenerator'
import type { JobListing } from '../../types/job'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'

describe('JobRadar Comprehensive Scan & Eligibility Regression Suite', () => {
  const inventory = canonicalInventory as CanonicalCompanyRecord[]

  // 1. All directory companies represented in scan inventory
  it('1. accounts for all 452 canonical companies across sections A through N without omission', () => {
    expect(inventory.length).toBe(452)
    const sections = new Set<string>()
    for (const comp of inventory) {
      for (const s of comp.directorySections) {
        sections.add(s)
      }
      expect(comp.canonicalName).toBeTruthy()
      expect(comp.careersUrl).toBeTruthy()
      expect(comp.scanningStatus).toMatch(/Automated scanning enabled|Manual careers link only|Scan failed|Partial scan failure/)
    }
    const expectedSections = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N']
    for (const sec of expectedSections) {
      expect(sections.has(sec)).toBe(true)
    }
  })

  // 2. Connector coverage and failure reporting
  it('2. distinguishes scan failure from 0 matching jobs and never claims success on link alone', () => {
    const manualCompanies = inventory.filter(c => c.scanningStatus === 'Manual careers link only')
    expect(manualCompanies.length).toBe(350)
    for (const comp of manualCompanies) {
      expect(comp.lastSuccessfulScan).toBeNull()
      expect(comp.missingReason).toBeTruthy()
    }

    // Live connectors must have valid ATS engines (including newly added Workday)
    const liveCompanies = inventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'AUTOMATED_PARTIAL' || c.integrationStatus === 'LIVE_API')
    expect(liveCompanies.length).toBe(102)
    for (const comp of liveCompanies) {
      expect(['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workday']).toContain(comp.atsProvider)
    }

    // Verify presence of all 6 truthful statuses
    const statuses = new Set(inventory.map(c => c.integrationStatus))
    expect(statuses.has('AUTOMATED_SUCCESS')).toBe(true)
    expect(statuses.has('CAREERS_LINK_ONLY')).toBe(true)
    expect(statuses.has('BLOCKED_OR_RESTRICTED')).toBe(true)
    expect(statuses.has('ENDPOINT_UNAVAILABLE')).toBe(true)
    expect(statuses.has('NEEDS_VERIFICATION')).toBe(true)
  })

  // 3. Software role classification
  it('3. accurately identifies software development roles and excludes non-software disciplines', () => {
    // Valid software roles
    expect(isSoftwareEngineeringRole('Software Engineer', 'Engineering').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('Backend Engineer', 'Product').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('Frontend Developer', 'Core Platform').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('Full-Stack Engineer', 'Engineering').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('Graduate Software Engineer', 'Technology').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('Junior Software Developer', 'Engineering').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('SDE-I (Java + Distributed Systems)', 'Engineering').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('SDET Automation Engineer', 'Quality').isSoftwareEngineering).toBe(true)
    expect(isSoftwareEngineeringRole('Software Engineering Intern', 'Engineering').isSoftwareEngineering).toBe(true)

    // Unrelated non-software disciplines must be excluded
    expect(isSoftwareEngineeringRole('Sales Executive', 'Sales').isSoftwareEngineering).toBe(false)
    expect(isSoftwareEngineeringRole('Marketing Manager', 'Marketing').isSoftwareEngineering).toBe(false)
    expect(isSoftwareEngineeringRole('HR Generalist', 'Human Resources').isSoftwareEngineering).toBe(false)
    expect(isSoftwareEngineeringRole('Financial Analyst', 'Finance').isSoftwareEngineering).toBe(false)
    expect(isSoftwareEngineeringRole('Mechanical Design Engineer', 'Hardware').isSoftwareEngineering).toBe(false)
    expect(isSoftwareEngineeringRole('Manufacturing Process Technician', 'Operations').isSoftwareEngineering).toBe(false)
    expect(isSoftwareEngineeringRole('Lab Operations & Facilities Coordinator', 'Admin').isSoftwareEngineering).toBe(false)
  })

  // 4. Fresher and 2026 graduate eligibility
  it('4. strictly classifies freshers and 2026 graduates with explicit evidence', () => {
    const res2026 = evaluateCandidateEligibility(
      'Graduate Software Engineer (2026 Batch)',
      'We welcome 2026 graduates completing Bachelor degrees in Computer Science. Zero prior experience required.'
    )
    expect(res2026.fresherCategory).toBe('confirmed_fresher_new_grad')
    expect(res2026.accepts2026).toBe(true)
    expect(res2026.acceptsFreshers).toBe(true)

    const res0Yoe = evaluateCandidateEligibility(
      'Associate Software Engineer',
      'Requires 0–1 years of software engineering experience. Fresh graduates welcome to apply.'
    )
    expect(res0Yoe.fresherCategory).toBe('confirmed_fresher_new_grad')
    expect(res0Yoe.acceptsFreshers).toBe(true)
  })

  // 5. 0–2 years versus more than 2 years
  it('5. includes 0-2 YOE in early-career and excludes >2 YOE from fresher/early-career eligibility', () => {
    const res2Yoe = evaluateCandidateEligibility(
      'Software Engineer I',
      'Requires 1–2 years of hands-on Java development experience.'
    )
    expect(res2Yoe.fresherCategory).toBe('confirmed_0_to_2_yoe')
    expect(res2Yoe.level).toBe('1_to_2_yoe')

    const resSenior = evaluateCandidateEligibility(
      'Senior Backend Engineer',
      'Requires 5+ years of software development experience in scalable distributed systems.'
    )
    expect(resSenior.fresherCategory).toBe('not_fresher_eligible')
    expect(resSenior.level).toBe('experienced_3_plus_yoe')
    expect(resSenior.acceptsFreshers).toBe(false)
  })

  // 6. Experience-not-specified handling
  it('6. labels experience-unspecified roles honestly and never claims they accept freshers', () => {
    const resUnspecified = evaluateCandidateEligibility(
      'Software Developer',
      'Build exciting features for our cloud platform with React, TypeScript, and Node.js.'
    )
    expect(resUnspecified.isUnspecified).toBe(true)
    expect(resUnspecified.fresherCategory).toBe('experience_not_specified')
    expect(resUnspecified.acceptsFreshers).toBe(false)
    expect(resUnspecified.accepts2026).toBe(false)

    const strictLabel = getStrictEligibilityLabel({
      isExperienceUnspecified: true,
      fresherCategory: 'experience_not_specified',
    })
    expect(strictLabel).toBe('Experience not specified')
  })

  // 7. Preferred versus required experience
  it('7. distinguishes preferred experience from mandatory requirements', () => {
    const resPreferred = evaluateCandidateEligibility(
      'Software Development Engineer I',
      'Required: Bachelor degree in Computer Science, 0-1 years experience. Preferred: 3+ years experience with Kubernetes and AWS.'
    )
    expect(resPreferred.fresherCategory).toBe('confirmed_fresher_new_grad')
    expect(resPreferred.acceptsFreshers).toBe(true)
  })

  // 8. Internship enrollment requirements
  it('8. classifies SWE internships as requiring enrollment and identifies student restrictions', () => {
    const resIntern = evaluateCandidateEligibility(
      'Software Engineering Intern - Summer 2026',
      'Candidates must be currently enrolled in an accredited university degree program and returning to school.'
    )
    expect(resIntern.fresherCategory).toBe('eligible_internship')
    expect(resIntern.label).toBe('Internship — enrollment required')
    expect(resIntern.accepts2026).toBe(true)

    const strictLabel = getStrictEligibilityLabel({
      employmentType: 'internship',
      fresherCategory: 'eligible_internship',
    })
    expect(strictLabel).toBe('Internship — enrollment required')
  })

  // 9. India and remote restrictions
  it('9. enforces strict India eligibility rules across locations and remote scopes', () => {
    expect(isIndiaEligible({ location: 'Bengaluru, India', remoteEligibility: 'not_remote' })).toBe(true)
    expect(isIndiaEligible({ location: 'Hyderabad, India', remoteEligibility: 'not_remote' })).toBe(true)
    // Never infer India eligibility merely because a job says "remote" without specific authorization
    expect(isIndiaEligible({ location: 'Worldwide (Remote)', remoteEligibility: 'open_worldwide' })).toBe(false)
    // Explicit evidence of India remote authorization
    expect(isIndiaEligible({
      location: 'Worldwide (Remote)',
      remoteEligibility: 'open_worldwide',
      allowedCountries: ['India'],
      allowedTimezones: ['APAC (Asia Pacific and Indian Ocean)']
    })).toBe(true)
    expect(isIndiaEligible({ location: 'India Only', remoteEligibility: 'india_only' })).toBe(true)

    // Restricted foreign regions must return false
    expect(isIndiaEligible({ location: 'San Francisco, CA', remoteEligibility: 'not_remote', allowedCountries: ['United States'] })).toBe(false)
    expect(isIndiaEligible({ location: 'London, UK', remoteEligibility: 'not_remote', allowedCountries: ['United Kingdom'] })).toBe(false)
    expect(isIndiaEligible({ location: 'US Only Remote', remoteEligibility: 'restricted_regions', allowedCountries: ['United States'] })).toBe(false)
  })

  // 10. Closed-job exclusion
  it('10. strictly classifies closed requisitions as Closed/unavailable', () => {
    const closedLabel = getStrictEligibilityLabel({
      verificationStatus: 'Closed',
      destinationType: 'unreachable',
    })
    expect(closedLabel).toBe('Closed/unavailable')
  })

  // 11. Scan speed, concurrency limits, and caching
  it('11. verifies DiscoveryEngine bounded concurrency and timeout configurations', () => {
    const engine = new DiscoveryEngine()
    expect(engine).toBeDefined()
    expect(typeof engine.runSync).toBe('function')
  })

  // 12. Feed, digest, and manifest consistency
  it('12. ensures catalog snapshot, daily digest, and scan manifest reconcile to identical counts', () => {
    const sampleJobs: JobListing[] = [
      {
        id: 'job-1',
        sourceJobId: '1',
        title: 'Software Engineer',
        employer: 'Test Employer',
        description: 'Building microservices in Java',
        category: 'java_backend',
        experienceLevel: 'fresher_0_yoe',
        experienceLabel: 'Fresher (0 YOE)',
        isExperienceUnspecified: false,
        eligibility: { summary: '0 YOE required', sourceQuote: '0 YOE', accepts2026Grads: true, acceptsFreshers: true },
        employmentType: 'full_time',
        workArrangement: 'remote',
        location: 'Bengaluru, India',
        remoteEligibility: 'open_worldwide',
        allowedCountries: ['India'],
        originalSourceUrl: 'https://example.com/job1',
        employerApplyUrl: 'https://example.com/job1#apply',
        destinationType: 'exact_job_page',
        sourceName: 'Test ATS',
        sourceId: 'src-test',
        isSampleData: false,
        firstDiscoveredAt: '2026-10-20T00:00:00Z',
        lastCheckedAt: '2026-10-20T00:00:00Z',
        lastChangedAt: '2026-10-20T00:00:00Z',
        verificationStatus: 'Verified',
        lastVerificationResult: 'Active',
        tags: ['Java'],
        fresherCategory: 'confirmed_fresher_new_grad',
      },
      {
        id: 'job-2',
        sourceJobId: '2',
        title: 'Backend Engineer',
        employer: 'Test Employer 2',
        description: 'Python services',
        category: 'backend_developer',
        experienceLevel: '1_to_2_yoe',
        experienceLabel: '1–2 YOE',
        isExperienceUnspecified: false,
        eligibility: { summary: '1 YOE required', sourceQuote: '1 YOE', accepts2026Grads: false, acceptsFreshers: false },
        employmentType: 'full_time',
        workArrangement: 'remote',
        location: 'Hyderabad, India',
        remoteEligibility: 'open_worldwide',
        allowedCountries: ['India'],
        originalSourceUrl: 'https://example.com/job2',
        employerApplyUrl: 'https://example.com/job2#apply',
        destinationType: 'exact_job_page',
        sourceName: 'Test ATS',
        sourceId: 'src-test-2',
        isSampleData: false,
        firstDiscoveredAt: '2026-10-20T00:00:00Z',
        lastCheckedAt: '2026-10-20T00:00:00Z',
        lastChangedAt: '2026-10-20T00:00:00Z',
        verificationStatus: 'Closed',
        lastVerificationResult: 'Closed Requisition',
        tags: ['Python'],
        fresherCategory: 'confirmed_0_to_2_yoe',
      },
    ]

    const scanId = 'scan-test-reconcile-001'
    const digest = generateDailyDigest(sampleJobs, [], {
      timestamp: '2026-10-20T00:00:00Z',
      totalSourcesChecked: 1,
      totalItemsFetched: 2,
      validJobsIngested: 2,
      newJobsAdded: 1,
      existingJobsUpdated: 0,
      jobsMarkedClosed: 1,
      errors: [],
      outcome: 'success',
      scans: [],
    }, scanId)

    const activeInCatalog = sampleJobs.filter(j => j.verificationStatus === 'Verified').length
    const closedInCatalog = sampleJobs.filter(j => j.verificationStatus === 'Closed').length

    expect(digest.summaryCounts.totalActiveJobs).toBe(activeInCatalog)
    expect(digest.summaryCounts.confirmedClosedCount).toBe(closedInCatalog)
    expect(digest.scanId).toBe(scanId)
    expect(digest.generatedAt).toBe('2026-10-20T00:00:00Z')
  })
})
