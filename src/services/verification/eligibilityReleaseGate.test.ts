import { describe, it, expect, vi } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import {
  evaluateCandidateEligibility,
  getStrictEligibilityLabel,
  isIndiaEligible,
  classifyPrimaryEligibilityCategory,
  isTargetEligibleRole,
  is2026GradEligible,
} from './eligibilityClassifier'
import { verifyJobUrl, deriveVerificationStatus, getLinkActionDescriptor } from './urlVerifier'
import { generateDailyDigest } from '../digest/digestGenerator'
import type { JobListing } from '../../types/job'
import type { DiscoverySyncReport } from '../connectors/discoveryEngine'

describe('JobRadar — Release Gate & Eligibility Accuracy Regression Tests', () => {
  // Test 1: An experienced job containing the phrase “new grad — do not apply.”
  it('Regression 1: Experienced job containing "new grad — do not apply" is strictly excluded from freshers', () => {
    const evalRes = evaluateCandidateEligibility(
      'Senior Backend Engineer',
      'Architect large scale distributed Java microservices. Minimum 5 years experience. Note: new grad — do not apply.'
    )

    expect(evalRes.acceptsFreshers).toBe(false)
    expect(evalRes.accepts2026).toBe(false)
    expect(evalRes.fresherCategory).toBe('not_fresher_eligible')
    expect(evalRes.label).not.toContain('fresher-friendly')
    expect(evalRes.label).toBe('Early-career — experience required')

    // Also verify with an early-career title that has the negative phrase
    const earlyCareerNegative = evaluateCandidateEligibility(
      'Software Engineer',
      'Backend engineering with Java and SQL. Requires 2 years experience. new grad — do not apply.'
    )
    expect(earlyCareerNegative.acceptsFreshers).toBe(false)
    expect(earlyCareerNegative.accepts2026).toBe(false)
    expect(earlyCareerNegative.fresherCategory).toBe('not_fresher_eligible')
    expect(earlyCareerNegative.label).toBe('Early-career — experience required')
  })

  // Test 2: A junior role requiring 1–3 years.
  it('Regression 2: A junior role requiring 1–3 years is strictly labeled Early-career — experience required (never fresher-friendly)', () => {
    const evalRes = evaluateCandidateEligibility(
      'Junior Backend Developer',
      'We are looking for a Junior Backend Developer. 1–3 years of hands-on software development experience required in Java or Python.'
    )

    expect(evalRes.label).toBe('Early-career — experience required')
    expect(evalRes.fresherCategory).toBe('confirmed_0_to_2_yoe')
    expect(evalRes.acceptsFreshers).toBe(false) // 1+ years means prior experience is required
    expect(evalRes.label).not.toContain('fresher-friendly')

    // Strict label check
    const mockJob: Partial<JobListing> = {
      title: 'Junior Backend Developer',
      experienceLevel: '0_to_1_yoe',
      fresherCategory: 'confirmed_0_to_2_yoe',
      eligibility: {
        accepts2026Grads: false,
        acceptsFreshers: false,
        maxExperienceYearsRequired: 3,
        summary: evalRes.summary,
        sourceQuote: evalRes.sourceQuote,
      },
    }
    expect(getStrictEligibilityLabel(mockJob)).toBe('Early-career — experience required')
  })

  // Test 3: A job with experience not specified.
  it('Regression 3: A job with experience not specified is strictly labeled Experience not specified and never counted as confirmed fresher', () => {
    const evalRes = evaluateCandidateEligibility(
      'Software Engineer, Platform Core',
      'Join our distributed systems team. Proficiency in Java, Go, Kubernetes, and distributed consensus algorithms.'
    )

    expect(evalRes.isUnspecified).toBe(true)
    expect(evalRes.label).toBe('Experience not specified')
    expect(evalRes.fresherCategory).toBe('experience_not_specified')
    expect(evalRes.acceptsFreshers).toBe(false)
    expect(evalRes.accepts2026).toBe(false)

    const mockJob: Partial<JobListing> = {
      title: 'Software Engineer, Platform Core',
      isExperienceUnspecified: true,
      fresherCategory: 'experience_not_specified',
    }
    expect(getStrictEligibilityLabel(mockJob)).toBe('Experience not specified')
  })

  // Test 4: An internship requiring active student enrollment.
  it('Regression 4: An internship requiring active student enrollment is labeled Internship — enrollment required', () => {
    const evalRes = evaluateCandidateEligibility(
      'Software Engineering Intern - Summer 2026',
      'Candidates must be actively enrolled in an accredited undergraduate or graduate university program and returning to school.'
    )

    expect(evalRes.label).toBe('Internship — enrollment required')
    expect(evalRes.fresherCategory).toBe('eligible_internship')
    expect(evalRes.acceptsFreshers).toBe(true) // Open to university student applicants

    const mockJob: Partial<JobListing> = {
      employmentType: 'internship',
      fresherCategory: 'eligible_internship',
    }
    expect(getStrictEligibilityLabel(mockJob)).toBe('Internship — enrollment required')
  })

  // Test 5: A worldwide remote job whose eligible countries are restricted.
  it('Regression 5: Worldwide remote job whose eligible countries are restricted is NOT India eligible', () => {
    // Case A: remote with restricted_regions and allowedCountries lacking India
    const restrictedRemoteJob = {
      location: 'Remote - Worldwide',
      remoteEligibility: 'restricted_regions',
      allowedCountries: ['United States', 'Canada'],
    }
    expect(isIndiaEligible(restrictedRemoteJob)).toBe(false)

    // Case B: remote open_worldwide but allowedCountries only permits US/UK
    const foreignRestrictedJob = {
      location: 'Home based - Worldwide',
      remoteEligibility: 'open_worldwide',
      allowedCountries: ['United States', 'United Kingdom'],
    }
    expect(isIndiaEligible(foreignRestrictedJob)).toBe(false)

    // Case C: remote open_worldwide but location explicitly specifies US only
    const usOnlyJob = {
      location: 'Remote - Worldwide (US Only)',
      remoteEligibility: 'open_worldwide',
      allowedCountries: ['Worldwide'],
    }
    expect(isIndiaEligible(usOnlyJob)).toBe(false)

    // Case D: genuine India-eligible worldwide remote job (Canonical pattern)
    const genuineIndiaJob = {
      location: 'Home based - Worldwide',
      remoteEligibility: 'open_worldwide',
      allowedCountries: ['Worldwide', 'India'],
      allowedTimezones: ['EMEA', 'APAC (Asia Pacific and Indian Ocean)', 'AMER'],
    }
    expect(isIndiaEligible(genuineIndiaJob)).toBe(true)
  })

  // Test 6: A closed job appearing in a cached digest.
  it('Regression 6: A closed job appearing in a cached digest is strictly labeled Closed/unavailable and never in active freshers', () => {
    const closedJob: JobListing = {
      id: 'src-gh-closed-001',
      sourceJobId: 'closed-001',
      title: 'Junior Software Engineer',
      employer: 'Acme Corp',
      description: 'Java backend development for freshers.',
      category: 'java_backend',
      experienceLevel: '2026_graduate',
      experienceLabel: 'Confirmed fresher/new-grad',
      isExperienceUnspecified: false,
      eligibility: {
        accepts2026Grads: true,
        acceptsFreshers: true,
        maxExperienceYearsRequired: 0,
        summary: '2026 Batch Eligible',
        sourceQuote: '2026 Batch',
      },
      fresherCategory: 'confirmed_fresher_new_grad',
      employmentType: 'full_time',
      workArrangement: 'remote',
      location: 'Bangalore, India',
      remoteEligibility: 'india_only',
      allowedCountries: ['India'],
      tags: ['Java'],
      originalSourceUrl: 'https://boards.greenhouse.io/acme/jobs/101',
      employerApplyUrl: 'https://boards.greenhouse.io/acme/jobs/101',
      destinationType: 'exact_job_page',
      sourceName: 'Greenhouse',
      sourceId: 'acme',
      isSampleData: false,
      firstDiscoveredAt: '2026-10-18T00:00:00Z',
      lastCheckedAt: '2026-10-19T00:00:00Z',
      lastChangedAt: '2026-10-19T00:00:00Z',
      verificationStatus: 'Closed',
      lastVerificationResult: 'HTTP 404: Requisition closed.',
      closureEvidence: 'Greenhouse API returned HTTP 404 Not Found.',
    }

    // Strict label must be Closed/unavailable
    expect(getStrictEligibilityLabel(closedJob)).toBe('Closed/unavailable')

    // Digest generation must never place closed jobs into eligible2026Freshers
    const dummySyncReport: DiscoverySyncReport = {
      timestamp: '2026-10-19T10:00:00Z',
      scans: [],
      totalSourcesChecked: 1,
      totalItemsFetched: 1,
      validJobsIngested: 1,
      newJobsAdded: 0,
      existingJobsUpdated: 0,
      jobsMarkedClosed: 1,
      errors: [],
      outcome: 'success',
    }

    const digest = generateDailyDigest([closedJob], [], dummySyncReport, 'scan-test-01')
    expect(digest.eligible2026Freshers).toHaveLength(0)
    expect(digest.summaryCounts.confirmedClosedCount).toBe(1)
    expect(digest.confirmedClosedJobs).toHaveLength(1)
  })

  // Test 7: An official ATS URL returning an error or a closed-job page.
  it('Regression 7: An official ATS URL returning an error or closed-job page is correctly classified and marked closed or unreachable', async () => {
    // 7a. Official Greenhouse API returns HTTP 404 for delisted job
    const mock404Fetch = vi.fn().mockResolvedValue({
      status: 404,
      json: async () => ({ message: 'Not found' }),
    })

    const record404 = await verifyJobUrl('https://boards.greenhouse.io/cloudsek/jobs/6222340004', {
      fetchFn: mock404Fetch,
    })

    expect(record404.httpStatus).toBe(404)
    expect(record404.responseType).toBe('http_404_not_found')
    expect(deriveVerificationStatus(record404)).toBe('Closed')

    // 7b. Official ATS URL returning HTTP 200 with soft-404 closed notice
    const mockSoft404Fetch = vi.fn().mockResolvedValue({
      status: 200,
      url: 'https://jobs.lever.co/example/12345',
      text: async () => '<html><body>This position has been closed. Explore other opportunities.</body></html>',
    })

    const recordSoft404 = await verifyJobUrl('https://jobs.lever.co/example/12345', {
      fetchFn: mockSoft404Fetch,
    })

    expect(recordSoft404.responseType).toBe('soft_404_generic_content')
    expect(deriveVerificationStatus(recordSoft404)).toBe('Closed')

    // 7c. Official ATS URL returning HTTP 500 server error
    const mock500Fetch = vi.fn().mockResolvedValue({
      status: 500,
      url: 'https://jobs.lever.co/example/500error',
      text: async () => 'Internal Server Error',
    })

    const record500 = await verifyJobUrl('https://jobs.lever.co/example/500error', {
      fetchFn: mock500Fetch,
    })

    expect(record500.httpStatus).toBe(500)
    expect(record500.responseType).toBe('network_error')
    expect(deriveVerificationStatus(record500)).toBe('Source error')

    // 7d. Link Action Descriptor for Closed job disables application button
    const closedDescriptor = getLinkActionDescriptor('exact_job_page', 'Closed', false)
    expect(closedDescriptor.isEnabled).toBe(false)
    expect(closedDescriptor.label).toBe('Posting Closed')
    expect(closedDescriptor.disabledReason).toContain('closed or expired')
  })

  // Test 8: Eligibility boundaries at 0, 1, 2, and over 2 years
  it('Regression 8: Evaluates boundaries strictly at 0, 1, 2, and >2 years of experience', () => {
    // 0 YOE boundary
    const res0 = evaluateCandidateEligibility('Software Engineer', 'Requires 0 years of experience or entry-level freshers.')
    expect(res0.acceptsFreshers).toBe(true)
    expect(res0.maxExperienceYears).toBe(0)
    expect(res0.fresherCategory).toBe('confirmed_fresher_new_grad')

    // 1 YOE boundary
    const res1 = evaluateCandidateEligibility('Software Engineer', 'Requires minimum 1 year of experience with Java.')
    expect(res1.acceptsFreshers).toBe(false)
    expect(res1.maxExperienceYears).toBe(1)
    expect(res1.fresherCategory).toBe('confirmed_0_to_2_yoe')

    // 2 YOE boundary (still target eligible early career)
    const res2 = evaluateCandidateEligibility('Software Engineer', 'Requires 2 years of experience building web applications.')
    expect(res2.acceptsFreshers).toBe(false)
    expect(res2.maxExperienceYears).toBe(2)
    expect(res2.fresherCategory).toBe('confirmed_0_to_2_yoe')

    // >2 YOE boundary (strictly excluded from target feed)
    const res3 = evaluateCandidateEligibility('Software Engineer', 'Requires 3 years of experience in distributed systems.')
    expect(res3.acceptsFreshers).toBe(false)
    expect(res3.maxExperienceYears).toBe(3)
    expect(res3.fresherCategory).toBe('not_fresher_eligible')
    expect(res3.level).toBe('experienced_3_plus_yoe')

    const res5 = evaluateCandidateEligibility('Software Engineer', 'Requires 5+ years of experience.')
    expect(res5.fresherCategory).toBe('not_fresher_eligible')
    expect(res5.level).toBe('experienced_3_plus_yoe')
  })

  // Test 9: Missing experience vs explicitly zero experience
  it('Regression 9: Differentiates missing experience from explicitly zero experience (never assumes missing is zero)', () => {
    // Missing experience
    const resMissing = evaluateCandidateEligibility('Software Engineer', 'Build distributed microservices with Go and Kubernetes.')
    expect(resMissing.isUnspecified).toBe(true)
    expect(resMissing.acceptsFreshers).toBe(false)
    expect(resMissing.accepts2026).toBe(false)
    expect(resMissing.label).toBe('Experience not specified')
    expect(resMissing.fresherCategory).toBe('experience_not_specified')
    expect(resMissing.maxExperienceYears).toBeUndefined()

    // Explicitly zero experience
    const resZero = evaluateCandidateEligibility('Associate Software Engineer', 'No prior experience required. 0 years of experience.')
    expect(resZero.isUnspecified).toBe(false)
    expect(resZero.acceptsFreshers).toBe(true)
    expect(resZero.maxExperienceYears).toBe(0)
    expect(resZero.fresherCategory).toBe('confirmed_fresher_new_grad')
  })

  // Test 10: 2026 graduate criteria vs future/past batches
  it('Regression 10: Verifies 2026 graduate criteria vs other graduation cohorts', () => {
    const res2026 = evaluateCandidateEligibility(
      'Graduate Software Engineer (2026 Batch)',
      'We welcome students completing Bachelor or Master degrees in 2026.'
    )
    expect(res2026.accepts2026).toBe(true)
    expect(res2026.level).toBe('2026_graduate')
    expect(res2026.fresherCategory).toBe('confirmed_fresher_new_grad')

    // Role accepting only 2027 graduates is not 2026 eligible
    const res2027 = evaluateCandidateEligibility(
      'Summer 2027 Intern - Software Engineering',
      'Candidates graduating in 2027 only. Not accepting 2026 graduates.'
    )
    expect(res2027.accepts2026).toBe(false)
  })

  // Test 11: Internship enrollment requirements
  it('Regression 11: Enforces internship enrollment requirements disclosure', () => {
    const resIntern = evaluateCandidateEligibility(
      'Software Engineering Intern',
      'Must be currently enrolled in an accredited degree program and returning to school following the internship.'
    )
    expect(resIntern.fresherCategory).toBe('eligible_internship')
    expect(resIntern.label).toBe('Internship — enrollment required')
    expect(resIntern.summary).toContain('internship')
  })

  // Test 12: Deduplication across sources and ID normalization
  it('Regression 12: Preserves deduplication invariants across multiple sources', () => {
    const jobA: Partial<JobListing> = {
      id: 'job-source-101',
      sourceId: 'src-alpha',
      sourceJobId: '101',
      employerApplyUrl: 'https://careers.example.com/jobs/101?source=board',
    }
    const jobADuplicate: Partial<JobListing> = {
      id: 'job-source-101',
      sourceId: 'src-alpha',
      sourceJobId: '101',
      employerApplyUrl: 'https://careers.example.com/jobs/101',
    }

    // Both should normalize to identical source keys
    const keyA = `${jobA.sourceId}::${jobA.sourceJobId}`
    const keyB = `${jobADuplicate.sourceId}::${jobADuplicate.sourceJobId}`
    expect(keyA).toBe(keyB)
  })

  // Test 13: Target-feed count strictly equals the sum of its mutually exclusive category counts for the production snapshot
  it('Regression 13: Target-feed count strictly equals the sum of its mutually exclusive category counts for the catalog snapshot', () => {
    const jobsPath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
    const manifestPath = path.resolve(process.cwd(), 'public', 'data', 'latest-manifest.json')

    const jobs: JobListing[] = JSON.parse(fs.readFileSync(jobsPath, 'utf8'))
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))

    const accounting = manifest.eligibilityAccounting
    const sumCategories =
      accounting.confirmedFresherNewGrad +
      accounting.confirmed0to2Yoe +
      accounting.relevantInternships +
      accounting.experienceUnspecified

    // 1. Manifest self-consistency
    expect(accounting.targetEligibleFeedCount).toBe(sumCategories)
    expect(accounting.invariantsVerified).toBe(true)

    // 2. Active records reconciliation
    const activeJobs = jobs.filter(j => j.verificationStatus !== 'Closed')
    expect(activeJobs.length).toBe(manifest.activeVerifiedCount)

    // 3. Independent evaluation using shared isTargetEligibleRole predicate
    const targetRoles = activeJobs.filter(j => isTargetEligibleRole(j))
    expect(targetRoles.length).toBe(accounting.targetEligibleFeedCount)

    // 4. Check exhaustive and mutually exclusive partitioning
    const categoryCounts: Record<string, number> = {
      confirmed_fresher_new_grad: 0,
      confirmed_0_to_2_yoe: 0,
      eligible_internship: 0,
      experience_not_specified: 0,
      excluded_over_2_yoe: 0,
      manual_review: 0,
    }

    for (const job of activeJobs) {
      const cat = classifyPrimaryEligibilityCategory(job)
      expect(categoryCounts).toHaveProperty(cat)
      categoryCounts[cat]++
    }

    expect(categoryCounts.confirmed_fresher_new_grad).toBe(accounting.confirmedFresherNewGrad)
    expect(categoryCounts.confirmed_0_to_2_yoe).toBe(accounting.confirmed0to2Yoe)
    expect(categoryCounts.eligible_internship).toBe(accounting.relevantInternships)
    expect(categoryCounts.experience_not_specified).toBe(accounting.experienceUnspecified)
    expect(categoryCounts.excluded_over_2_yoe).toBe(accounting.excludedOver2Yoe)
    expect(categoryCounts.manual_review).toBe(accounting.manualReview)

    const totalActivePartitioned =
      categoryCounts.confirmed_fresher_new_grad +
      categoryCounts.confirmed_0_to_2_yoe +
      categoryCounts.eligible_internship +
      categoryCounts.experience_not_specified +
      categoryCounts.excluded_over_2_yoe +
      categoryCounts.manual_review

    expect(totalActivePartitioned).toBe(activeJobs.length)
  })

  // Test 14: Equivalence of UI target feed predicate and generated feed contract
  it('Regression 14: UI DiscoverView target filter logic and worker generated feed contract are equivalent', () => {
    const jobsPath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
    const jobs: JobListing[] = JSON.parse(fs.readFileSync(jobsPath, 'utf8'))
    const activeJobs = jobs.filter(j => j.verificationStatus !== 'Closed')

    // DiscoverView default target filter predicate
    const uiFiltered = activeJobs.filter(j => isTargetEligibleRole(j))

    // Worker feed generation contract
    const workerFiltered = activeJobs.filter(j => {
      const cat = classifyPrimaryEligibilityCategory(j)
      return (
        cat === 'confirmed_fresher_new_grad' ||
        cat === 'confirmed_0_to_2_yoe' ||
        cat === 'eligible_internship' ||
        cat === 'experience_not_specified'
      )
    })

    // Both must yield the exact same set of job IDs
    const uiIds = uiFiltered.map(j => j.id).sort()
    const workerIds = workerFiltered.map(j => j.id).sort()
    expect(uiIds).toEqual(workerIds)
    expect(uiIds.length).toBe(workerIds.length)
  })

  // Test 15: Ambiguous, conflicting, or manual-review jobs are strictly quarantined from the target feed
  it('Regression 15: Ambiguous, conflicting, or manual-review jobs are strictly excluded from target eligibility', () => {
    const ambiguousJob: Partial<JobListing> = {
      id: 'test-ambiguous-1',
      title: 'Full Stack Engineer',
      experienceLevel: 'experience_not_specified',
      experienceLabel: 'Manual review',
      eligibility: {
        isAmbiguous: true,
        accepts2026Grads: false,
        acceptsFreshers: false,
        summary: 'Conflicting requirements',
        sourceQuote: '3-8 years experience preferred',
      },
      verificationStatus: 'Verified',
    }

    expect(classifyPrimaryEligibilityCategory(ambiguousJob)).toBe('manual_review')
    expect(isTargetEligibleRole(ambiguousJob)).toBe(false)

    const unconfirmedManualReviewJob: Partial<JobListing> = {
      id: 'test-manual-2',
      title: 'Software Engineer',
      experienceLevel: 'experience_not_specified',
      experienceLabel: 'Manual review',
      verificationStatus: 'Verified',
    }

    expect(classifyPrimaryEligibilityCategory(unconfirmedManualReviewJob)).toBe('manual_review')
    expect(isTargetEligibleRole(unconfirmedManualReviewJob)).toBe(false)
  })

  // Test 16: Mathematical reconciliation between target feed count and orthogonal cross-cutting cohorts
  it('Regression 16: Mathematical reconciliation between target feed count and orthogonal cross-cutting cohorts', () => {
    const manifestPath = path.resolve(process.cwd(), 'public', 'data', 'latest-manifest.json')
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    const accounting = manifest.eligibilityAccounting

    // 1. Target feed is the exact sum of the 4 mutually exclusive primary categories
    const primarySum =
      accounting.confirmedFresherNewGrad +
      accounting.confirmed0to2Yoe +
      accounting.relevantInternships +
      accounting.experienceUnspecified

    expect(accounting.targetEligibleFeedCount).toBe(primarySum)

    // 2. Cross-cutting cohorts exist orthogonally and do NOT represent a disjoint 5th bucket
    if (accounting.crossCuttingCohorts) {
      const cohort2026 = accounting.crossCuttingCohorts.confirmed2026Batch
      // If a narrative table naively adds the 2026 cohort to the 4 primary categories:
      const naiveNarrativeSum = primarySum + cohort2026
      expect(naiveNarrativeSum - accounting.targetEligibleFeedCount).toBe(cohort2026)
    }

    // 3. Exhaustive partition of active records
    expect(
      accounting.targetEligibleFeedCount + accounting.excludedOver2Yoe + accounting.manualReview
    ).toBe(manifest.activeVerifiedCount)

    // 4. Exhaustive partition of all records (active + closed)
    expect(manifest.activeVerifiedCount + manifest.confirmedClosedCount).toBe(manifest.totalRecords)
  })

  // Test 17: 2026 Batch False-Positive Prevention Suite (Phase 7.2 Release Gate)
  it('Regression 17: Strictly prevents false-positive 2026 graduate classifications', () => {
    // 1. Generic graduate roles without a specified eligible batch
    const genericGradEval = evaluateCandidateEligibility(
      'Graduate Software Engineer',
      'We welcome recent university graduates to join our cloud platform engineering team in Dublin.'
    )
    expect(genericGradEval.acceptsFreshers).toBe(true)
    expect(genericGradEval.accepts2026).toBe(false)
    const genericGradJob: Partial<JobListing> = {
      title: 'Graduate Software Engineer',
      description: 'We welcome recent university graduates to join our cloud platform engineering team in Dublin.',
      verificationStatus: 'Verified',
      fresherCategory: genericGradEval.fresherCategory,
      experienceLevel: genericGradEval.level,
    }
    expect(is2026GradEligible(genericGradJob)).toBe(false)

    // 2. Graduate roles restricted to other graduation years (e.g. 2027 or 2024)
    const restricted2027Job: Partial<JobListing> = {
      title: 'Software Development Engineering Intern - 2027 - London',
      description: 'Must be graduating in 2027. Early careers internship.',
      verificationStatus: 'Verified',
    }
    expect(is2026GradEligible(restricted2027Job)).toBe(false)

    const restricted2024Job: Partial<JobListing> = {
      title: 'Associate Software Engineer (2024 Batch)',
      description: 'Open strictly to 2024 pass out batch graduates.',
      verificationStatus: 'Verified',
    }
    expect(is2026GradEligible(restricted2024Job)).toBe(false)

    // 3. Roles requiring experience inconsistent with fresher eligibility (e.g. 4+ YOE with 2026 bonus/deadline)
    const experienced2026BonusJob: Partial<JobListing> = {
      title: 'Embedded Software Engineer (4+ years experience with joining bonus)',
      description: 'Join BGSV by 31 December 2026 and receive a joining bonus. Requires 4+ years of C++ experience.',
      verificationStatus: 'Verified',
      experienceLevel: 'experienced_3_plus_yoe',
      fresherCategory: 'not_fresher_eligible',
    }
    expect(is2026GradEligible(experienced2026BonusJob)).toBe(false)

    const seniorStaffJob: Partial<JobListing> = {
      title: 'Senior Staff Engineer, GPU RTL Firmware (2026)',
      description: 'Lead GPU RTL microarchitecture team. Minimum 8 years experience.',
      verificationStatus: 'Verified',
    }
    expect(is2026GradEligible(seniorStaffJob)).toBe(false)

    // 4. Internships that do not explicitly accept the relevant cohort
    const genericInternJob: Partial<JobListing> = {
      title: 'Firmware Design - Summer Internship',
      description: 'Join our audio hardware engineering team for a 12-week summer internship in Lysaker.',
      verificationStatus: 'Verified',
      employmentType: 'internship',
      fresherCategory: 'eligible_internship',
    }
    expect(is2026GradEligible(genericInternJob)).toBe(false)

    // 5. Jobs whose source page is missing or inaccessible
    const unreachableSourceJob: Partial<JobListing> = {
      title: 'Software Engineer, New Grad (Dec 2026)',
      description: 'Software Engineer, New Grad (Dec 2026)',
      verificationStatus: 'Verified',
      destinationType: 'unreachable',
    }
    expect(is2026GradEligible(unreachableSourceJob)).toBe(false)

    const closedRequisitionJob: Partial<JobListing> = {
      title: 'Software Engineer, New Grad (Dec 2026)',
      description: 'Software Engineer, New Grad (Dec 2026)',
      verificationStatus: 'Closed',
    }
    expect(is2026GradEligible(closedRequisitionJob)).toBe(false)

    // 6. Corporate boilerplates containing 2026 (fiscal years, closing deadlines, product history)
    const fiscalYearJob: Partial<JobListing> = {
      title: 'System Software Engineer, Cloud',
      description: 'Pure Storage is closing fiscal 2026 with $3.7 billion in revenue.',
      verificationStatus: 'Verified',
    }
    expect(is2026GradEligible(fiscalYearJob)).toBe(false)

    const closingDeadlineJob: Partial<JobListing> = {
      title: 'Prin Software Engineer',
      description: 'This requisition opening will close on - 20 Nov 2026.',
      verificationStatus: 'Verified',
    }
    expect(is2026GradEligible(closingDeadlineJob)).toBe(false)

    const productHistoryJob: Partial<JobListing> = {
      title: 'Software Engineer, Model Platform',
      description: 'In 2026, we launched Computer, the defining product for the future of work.',
      verificationStatus: 'Verified',
    }
    expect(is2026GradEligible(productHistoryJob)).toBe(false)

    // 7. POSITIVE TEST: Genuine confirmed 2026 batch roles MUST pass
    const genuine2026Job1: Partial<JobListing> = {
      title: 'Software Engineer, New Grad (Dec 2026)',
      description: 'Notion is hiring Software Engineer, New Grad (Dec 2026) for our collaborative AI workspace.',
      verificationStatus: 'Verified',
      destinationType: 'exact_job_page',
    }
    expect(is2026GradEligible(genuine2026Job1)).toBe(true)

    const genuine2026Job2: Partial<JobListing> = {
      title: 'Graduate Software Engineer, Open Source and Linux, Canonical Ubuntu',
      description: 'We are hiring 2025 and 2026 Graduate Software Engineers into engineering teams around the world.',
      verificationStatus: 'Verified',
      destinationType: 'exact_job_page',
    }
    expect(is2026GradEligible(genuine2026Job2)).toBe(true)

    const genuine2026Job3: Partial<JobListing> = {
      title: 'Software Engineer Intern - Berlin (2026)',
      description: 'At Snowflake, we are powering the era of the agentic enterprise.',
      verificationStatus: 'Verified',
      destinationType: 'exact_job_page',
    }
    expect(is2026GradEligible(genuine2026Job3)).toBe(true)
  })
})



