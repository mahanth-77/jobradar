import { describe, it, expect } from 'vitest'
import type { JobListing } from '../../types/job'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'
import {
  is2026GradEligible,
  isFresherEligible,
  is0To2YoeEligible,
  isInternshipEligible,
  isUnspecifiedExpEligible,
  isTargetEligibleRole,
  classifyPrimaryEligibilityCategory,
  evaluateCandidateEligibility,
  isIndiaEligible,
  evaluateIndiaEligibility,
} from './eligibilityClassifier'

const canonicalInventory: CanonicalCompanyRecord[] = canonicalInventoryData as CanonicalCompanyRecord[]

describe('Complete Company Coverage & 2026 Batch Eligibility Verification', () => {
  describe('2026 Graduate & 5 Target Group Eligibility Predicates', () => {
    it('accurately identifies genuine 2026 graduating batch roles', () => {
      const explicit2026Role: Partial<JobListing> = {
        title: 'Software Development Engineer - 2026 Batch',
        employer: 'Amazon',
        verificationStatus: 'Verified',
        experienceLevel: '2026_graduate',
        fresherCategory: 'confirmed_fresher_new_grad',
        eligibility: {
          summary: 'Open to 2026 graduating students',
          sourceQuote: '2026 Batch graduates eligible',
          accepts2026Grads: true,
          acceptsFreshers: true,
        },
      }

      expect(is2026GradEligible(explicit2026Role)).toBe(true)
      expect(isFresherEligible(explicit2026Role)).toBe(true)
      expect(isTargetEligibleRole(explicit2026Role)).toBe(true)
    })

    it('identifies Graduate Engineer Trainee (GET) roles as 2026 and fresher eligible', () => {
      const getRole: Partial<JobListing> = {
        title: 'Graduate Engineer Trainee - Java',
        employer: 'L&T Technology Services',
        verificationStatus: 'Verified',
        experienceLevel: 'fresher_0_yoe',
        fresherCategory: 'confirmed_fresher_new_grad',
        eligibility: {
          summary: 'Open to fresh B.Tech/B.E. engineering graduates with 0 YOE',
          sourceQuote: 'B.E./B.Tech 2025/2026 batch candidates',
          accepts2026Grads: true,
          acceptsFreshers: true,
          maxExperienceYearsRequired: 0,
        },
      }

      expect(is2026GradEligible(getRole)).toBe(true)
      expect(isFresherEligible(getRole)).toBe(true)
      expect(isTargetEligibleRole(getRole)).toBe(true)
    })

    it('strictly enforces that a fresh-graduate label ALONE does not establish 2026 batch eligibility', () => {
      // General fresher/GET role without explicit 2026 batch mention
      const genericFresherRole: Partial<JobListing> = {
        title: 'Graduate Engineer Trainee - Full Stack',
        employer: 'Tata Consultancy Services',
        verificationStatus: 'Verified',
        experienceLevel: 'fresher_0_yoe',
        fresherCategory: 'confirmed_fresher_new_grad',
        experienceLabel: 'Confirmed fresher/new-grad',
        eligibility: {
          summary: 'Open to B.E./B.Tech graduates with 0 YOE',
          sourceQuote: 'Entry level software engineering graduate position',
          acceptsFreshers: true,
          accepts2026Grads: false, // NO 2026 evidence!
          maxExperienceYearsRequired: 0,
        },
      }

      // Must be fresher-eligible (0 YOE)
      expect(isFresherEligible(genericFresherRole)).toBe(true)
      // Must NOT be 2026-eligible without explicit evidence
      expect(is2026GradEligible(genericFresherRole)).toBe(false)
      // Still included in general entry-level target feed
      expect(isTargetEligibleRole(genericFresherRole)).toBe(true)
    })

    it('evaluateCandidateEligibility does not mark generic fresher text as accepts2026', () => {
      const evalResult = evaluateCandidateEligibility(
        'Graduate Software Engineer',
        'We are seeking recent university graduates with strong Java fundamentals. 0 years experience required.'
      )
      expect(evalResult.acceptsFreshers).toBe(true)
      expect(evalResult.accepts2026).toBe(false) // No 2026 evidence!
      expect(evalResult.level).toBe('fresher_0_yoe')
      expect(evalResult.fresherCategory).toBe('confirmed_fresher_new_grad')
    })

    it('verifies India eligibility requires explicit country location evidence, not merely remote', () => {
      // Generic remote without India evidence -> NOT India eligible
      const genericRemoteJob = {
        title: 'Software Engineer',
        location: 'Remote',
        workArrangement: 'remote',
      }
      expect(isIndiaEligible(genericRemoteJob)).toBe(false)
      const genericEval = evaluateIndiaEligibility(genericRemoteJob)
      expect(genericEval.status).toBe('remote_authorization_unclear')

      // Confirmed India Onsite -> India eligible
      const indiaOnsiteJob = {
        title: 'Software Engineer',
        location: 'Bengaluru, Karnataka, India',
        workArrangement: 'onsite',
      }
      expect(isIndiaEligible(indiaOnsiteJob)).toBe(true)

      // Confirmed India Remote -> India eligible
      const indiaRemoteJob = {
        title: 'Software Engineer',
        location: 'India - Remote',
        remoteEligibility: 'india_only',
        workArrangement: 'remote',
      }
      expect(isIndiaEligible(indiaRemoteJob)).toBe(true)
    })

    it('accurately isolates 0–2 YOE roles from strictly 0 YOE freshers', () => {
      const earlyCareerRole: Partial<JobListing> = {
        title: 'Associate Backend Engineer (1-2 YOE)',
        employer: 'Razorpay',
        verificationStatus: 'Verified',
        experienceLevel: '1_to_2_yoe',
        fresherCategory: 'confirmed_0_to_2_yoe',
        eligibility: {
          summary: 'Requires 1-2 years experience with Java/Spring Boot',
          sourceQuote: '1-2 years software development experience required',
          accepts2026Grads: false,
          acceptsFreshers: false,
          maxExperienceYearsRequired: 2,
        },
      }

      expect(is0To2YoeEligible(earlyCareerRole)).toBe(true)
      expect(isFresherEligible(earlyCareerRole)).toBe(false) // Requires 1+ YOE, not for 0 YOE freshers
      expect(is2026GradEligible(earlyCareerRole)).toBe(false)
      expect(isTargetEligibleRole(earlyCareerRole)).toBe(true) // Still part of 0-2 YOE target feed
    })

    it('preserves explicit legacy 0- YOE records without a cached fresher category', () => {
      const legacyGraduate: Partial<JobListing> = {
        title: 'Graduate Software Engineer',
        verificationStatus: 'Verified',
        experienceLevel: 'fresher_0_yoe',
        eligibility: {
          summary: 'Graduate role.',
          sourceQuote: 'Zero years of experience required.',
          accepts2026Grads: false,
          acceptsFreshers: true,
          maxExperienceYearsRequired: 0,
        },
      }

      expect(isFresherEligible(legacyGraduate)).toBe(true)
    })

    it.each<Partial<JobListing>>([
      { experienceLevel: '1_to_2_yoe' },
      { eligibility: { acceptsFreshers: false, accepts2026Grads: false, summary: '', sourceQuote: '' } },
      { fresherCategory: undefined, title: 'Software Engineer', description: 'Software internship program.' },
      { experienceLabel: 'Early-career — experience required' },
      { isExperienceUnspecified: true },
      { fresherCategory: 'experience_not_specified' },
      { fresherCategory: 'confirmed_0_to_2_yoe' },
    ])('rejects conflicting experience evidence despite a graduate label: %o', conflict => {
      expect(isFresherEligible({
        experienceLevel: 'fresher_0_yoe', experienceLabel: 'Confirmed fresher/new-grad',
        fresherCategory: 'confirmed_fresher_new_grad', ...conflict,
      })).toBe(false)
    })

    it('excludes enrollment-required internships from the confirmed fresher filter', () => {
      const enrollmentRequiredInternship: Partial<JobListing> = {
        title: 'Software Engineering Intern',
        verificationStatus: 'Verified',
        employmentType: 'internship',
        category: 'internship_graduate_program',
        experienceLevel: 'fresher_0_yoe',
        fresherCategory: 'eligible_internship',
        eligibility: {
          summary: 'Current student enrollment required',
          sourceQuote: 'Must be currently enrolled in an accredited degree program',
          accepts2026Grads: false,
          acceptsFreshers: true,
          maxExperienceYearsRequired: 0,
        },
      }

      expect(isInternshipEligible(enrollmentRequiredInternship)).toBe(true)
      expect(isFresherEligible(enrollmentRequiredInternship)).toBe(false)
    })

    it('uses the explicit internship eligibility label to override conflicting legacy fresher metadata', () => {
      const legacyInternship: Partial<JobListing> = {
        title: 'Graduate Engineering Associate',
        verificationStatus: 'Verified',
        experienceLevel: 'fresher_0_yoe',
        experienceLabel: 'Internship — enrollment required',
        fresherCategory: 'confirmed_fresher_new_grad',
        eligibility: {
          summary: 'Current student enrollment is required.',
          sourceQuote: 'Must be currently enrolled in a degree program.',
          accepts2026Grads: true,
          acceptsFreshers: true,
          maxExperienceYearsRequired: 0,
        },
      }

      expect(classifyPrimaryEligibilityCategory(legacyInternship)).toBe('eligible_internship')
      expect(isFresherEligible(legacyInternship)).toBe(false)
      expect(isInternshipEligible(legacyInternship)).toBe(true)
    })

    it('does not mistake a full-time university graduate program for an internship based on the broad category alone', () => {
      const fullTimeGraduateProgram: Partial<JobListing> = {
        title: '2027 University Graduate - Software Engineer',
        verificationStatus: 'Verified',
        category: 'internship_graduate_program',
        employmentType: 'graduate_program',
        experienceLevel: '2026_graduate',
        experienceLabel: 'Confirmed fresher/new-grad',
        fresherCategory: 'confirmed_fresher_new_grad',
        eligibility: {
          summary: 'Full-time university graduate role.',
          sourceQuote: 'University Graduate - Software Engineer',
          accepts2026Grads: true,
          acceptsFreshers: true,
          maxExperienceYearsRequired: 0,
        },
      }

      expect(classifyPrimaryEligibilityCategory(fullTimeGraduateProgram)).toBe('confirmed_fresher_new_grad')
      expect(isFresherEligible(fullTimeGraduateProgram)).toBe(true)
      expect(isInternshipEligible(fullTimeGraduateProgram)).toBe(false)
    })

    it('keeps the fresher filter aligned with the confirmed-fresher classification count', () => {
      const confirmedGraduate: Partial<JobListing> = {
        title: 'Graduate Software Engineer',
        verificationStatus: 'Verified',
        experienceLevel: 'fresher_0_yoe',
        fresherCategory: 'confirmed_fresher_new_grad',
        eligibility: {
          summary: 'Open to graduates with zero years of experience',
          sourceQuote: '0 years experience required',
          accepts2026Grads: false,
          acceptsFreshers: true,
          maxExperienceYearsRequired: 0,
        },
      }
      const internshipWithLegacyFreshersFlag: Partial<JobListing> = {
        title: 'Software Engineering Intern',
        verificationStatus: 'Verified',
        experienceLevel: 'fresher_0_yoe',
        employmentType: 'internship',
        category: 'internship_graduate_program',
        eligibility: {
          summary: 'Current student enrollment required',
          sourceQuote: 'Must be currently enrolled',
          accepts2026Grads: false,
          acceptsFreshers: true,
          maxExperienceYearsRequired: 0,
        },
      }

      expect(isFresherEligible(confirmedGraduate)).toBe(true)
      expect(isFresherEligible(internshipWithLegacyFreshersFlag)).toBe(false)
    })

    it('accurately flags SWE internships requiring student enrollment', () => {
      const internshipRole: Partial<JobListing> = {
        title: 'Software Engineering Intern - Summer 2026',
        employer: 'Google',
        verificationStatus: 'Verified',
        employmentType: 'internship',
        category: 'internship_graduate_program',
        fresherCategory: 'eligible_internship',
        eligibility: {
          summary: 'Current student enrollment required',
          sourceQuote: 'Must be currently enrolled in an accredited degree program graduating in 2026 or 2027',
          accepts2026Grads: true,
          acceptsFreshers: false,
        },
      }

      expect(isInternshipEligible(internshipRole)).toBe(true)
      expect(is2026GradEligible(internshipRole)).toBe(true)
      expect(isTargetEligibleRole(internshipRole)).toBe(true)
    })

    it('accurately isolates Experience Not Specified roles without assuming qualification', () => {
      const unspecRole: Partial<JobListing> = {
        title: 'Software Engineer - Platform Systems',
        employer: 'Cisco',
        verificationStatus: 'Verified',
        experienceLevel: 'experience_not_specified',
        isExperienceUnspecified: true,
        fresherCategory: 'experience_not_specified',
        eligibility: {
          summary: 'Experience criteria omitted from source posting.',
          sourceQuote: 'Experience criteria omitted from source posting.',
          accepts2026Grads: false,
          acceptsFreshers: false,
        },
      }

      expect(isUnspecifiedExpEligible(unspecRole)).toBe(true)
      expect(isFresherEligible(unspecRole)).toBe(false)
      expect(is2026GradEligible(unspecRole)).toBe(false)
      expect(isTargetEligibleRole(unspecRole)).toBe(true) // Admitted with explicit unconfirmed warning
    })

    it('strictly excludes senior roles (>2 YOE) from all 5 target predicates', () => {
      const seniorRole: Partial<JobListing> = {
        title: 'Staff Software Engineer - Distributed Storage',
        employer: 'Databricks',
        verificationStatus: 'Verified',
        experienceLevel: 'experienced_3_plus_yoe',
        fresherCategory: 'not_fresher_eligible',
        eligibility: {
          summary: 'Requires 6+ years professional software engineering experience.',
          sourceQuote: 'Minimum 6 years experience in Java/C++',
          accepts2026Grads: false,
          acceptsFreshers: false,
          maxExperienceYearsRequired: 6,
        },
      }

      expect(is2026GradEligible(seniorRole)).toBe(false)
      expect(isFresherEligible(seniorRole)).toBe(false)
      expect(is0To2YoeEligible(seniorRole)).toBe(false)
      expect(isInternshipEligible(seniorRole)).toBe(false)
      expect(isUnspecifiedExpEligible(seniorRole)).toBe(false)
      expect(isTargetEligibleRole(seniorRole)).toBe(false)
      expect(classifyPrimaryEligibilityCategory(seniorRole)).toBe('excluded_over_2_yoe')
    })

    it('strictly excludes closed roles from active target predicates', () => {
      const closedRole: Partial<JobListing> = {
        title: 'Software Engineer (2026 Batch)',
        employer: 'Microsoft',
        verificationStatus: 'Closed',
        experienceLevel: '2026_graduate',
        fresherCategory: 'confirmed_fresher_new_grad',
        eligibility: {
          summary: 'Closed requisition',
          sourceQuote: 'Requisition has closed',
          accepts2026Grads: true,
          acceptsFreshers: true,
        },
      }

      expect(is2026GradEligible(closedRole)).toBe(false)
      expect(isFresherEligible(closedRole)).toBe(false)
      expect(isTargetEligibleRole(closedRole)).toBe(false)
      expect(classifyPrimaryEligibilityCategory(closedRole)).toBe('closed_unavailable')
    })
  })

  describe('Company Directory & Invariant Accounting Verification', () => {
    it('verifies 100% of the 452 canonical companies are accounted for without gaps', () => {
      expect(canonicalInventory.length).toBe(452)

      const automated = canonicalInventory.filter(
        c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'AUTOMATED_PARTIAL' || c.integrationStatus === 'LIVE_API'
      ).length
      const careersOnly = canonicalInventory.filter(
        c => c.integrationStatus === 'CAREERS_LINK_ONLY'
      ).length
      const blocked = canonicalInventory.filter(
        c => c.integrationStatus === 'BLOCKED_OR_RESTRICTED'
      ).length
      const unavailable = canonicalInventory.filter(
        c => c.integrationStatus === 'ENDPOINT_UNAVAILABLE'
      ).length
      const needsVerification = canonicalInventory.filter(
        c => c.integrationStatus === 'NEEDS_VERIFICATION'
      ).length

      expect(automated).toBe(102)
      expect(careersOnly).toBe(324)
      expect(blocked).toBe(20)
      expect(unavailable).toBe(5)
      expect(needsVerification).toBe(1)

      // Total invariant sum check: must equal 452 exactly
      const sum = automated + careersOnly + blocked + unavailable + needsVerification
      expect(sum).toBe(452)
      expect(sum).toBe(canonicalInventory.length)
    })

    it('verifies honest automated coverage calculation (22.6%) vs canonical coverage (100%)', () => {
      const total = canonicalInventory.length
      const automated = canonicalInventory.filter(
        c => ['Automated scanning enabled', 'Scan failed', 'Partial scan failure'].includes(c.scanningStatus)
      ).length

      const automatedCoveragePct = Math.round((automated / total) * 1000) / 10
      expect(automatedCoveragePct).toBe(22.6)

      // Registry tracking coverage: all 452 companies have verified profiles & official URLs
      const verifiedProfiles = canonicalInventory.filter(
        c => c.companyVerificationStatus === 'Company verified'
      ).length
      const registryCoveragePct = Math.round((verifiedProfiles / total) * 100)
      expect(registryCoveragePct).toBe(100)
    })

    it('verifies ATS platform breakdown contains expected distributions', () => {
      const atsMap = new Map<string, number>()
      for (const c of canonicalInventory) {
        atsMap.set(c.atsProvider, (atsMap.get(c.atsProvider) || 0) + 1)
      }

      expect(atsMap.get('custom_portal')).toBe(319)
      expect(atsMap.get('workday')).toBe(86)
      expect(atsMap.get('greenhouse')).toBe(22)
      expect(atsMap.get('smartrecruiters')).toBe(12)
      expect(atsMap.get('lever')).toBe(7)
      expect(atsMap.get('ashby')).toBe(2)
      expect(atsMap.get('sap_successfactors')).toBe(3)
      expect(atsMap.get('oracle_cloud')).toBe(1)
    })
  })
})
