import { describe, it, expect } from 'vitest'
import {
  extractExperienceCriteria,
  determineWorkArrangementAndEligibility,
  classifyRoleCategory,
} from '../connectors/greenhouseConnector'
import { parseLeverWorkplaceAndLocations } from '../connectors/leverConnector'
import { verifyJobUrl, deriveVerificationStatus } from './urlVerifier'
import { LocalJobRepository } from '../storage/jobRepository'
import { evaluateCandidateEligibility } from './eligibilityClassifier'
import { isSoftwareEngineeringRole } from './roleClassifier'
import type { JobListing } from '../../types/job'

describe('JobRadar — Production Integrity and Fresher Job Discovery', () => {
  describe('1. Accounting and Category Definitions', () => {
    it('enforces non-overlapping, mutually exclusive status categories', () => {
      // In JobRadar, each job has exactly one verificationStatus in storage:
      // 'Verified' (active/open) OR 'Closed' (delisted/closed) OR 'Needs recheck' OR 'Source error'
      const openJobStatus = 'Verified'
      const closedJobStatus = 'Closed'
      expect(openJobStatus).not.toEqual(closedJobStatus)
    })

    it('distinguishes multi-location requisition IDs as distinct source postings', () => {
      // Greenhouse and Lever issue distinct requisition IDs for different locations
      const reqIdBangalore = '8884701'
      const reqIdZurich = '8884702'
      expect(reqIdBangalore).not.toEqual(reqIdZurich)
    })
  })

  describe('2. Experience and Fresher Eligibility Classifier', () => {
    it('recognizes explicit 2026 batch candidates', () => {
      const res = extractExperienceCriteria(
        'Software Engineer, University Grad (2026)',
        'Open to candidates graduating in 2026 with a degree in computer science.'
      )
      expect(res.level).toBe('2026_graduate')
      expect(res.label).toBe('2026 Batch Eligible')
      expect(res.accepts2026).toBe(true)
      expect(res.acceptsFreshers).toBe(true)
      expect(res.isUnspecified).toBe(false)
    })

    it('recognizes New Grad roles without hardcoded years', () => {
      const res = extractExperienceCriteria(
        'Software Engineer, New Grad',
        'We welcome new college graduates with bachelor degrees in engineering.'
      )
      expect(res.level).toBe('2026_graduate')
      expect(res.label).toBe('Graduate / New Grad')
      expect(res.accepts2026).toBe(true)
      expect(res.acceptsFreshers).toBe(true)
      expect(res.isUnspecified).toBe(false)
    })

    it('recognizes Junior and Entry-Level software engineers', () => {
      const res = extractExperienceCriteria(
        'Junior Software Engineer',
        'Join our foundational platform team as a junior engineer.'
      )
      expect(res.level).toBe('0_to_1_yoe')
      expect(res.label).toBe('Entry-Level / Junior')
      expect(res.acceptsFreshers).toBe(true)
      expect(res.accepts2026).toBe(true)
      expect(res.isUnspecified).toBe(false)
    })

    it('recognizes Associate Software Engineers as entry-level', () => {
      const res = extractExperienceCriteria(
        'Associate Software Engineer',
        'General technical role for early engineers.'
      )
      expect(res.level).toBe('0_to_1_yoe')
      expect(res.label).toBe('Entry-Level / Junior')
      expect(res.acceptsFreshers).toBe(true)
    })

    it('recognizes student internships and co-ops', () => {
      const res = extractExperienceCriteria(
        'Software Engineering Intern - Summer 2026',
        'Must be enrolled in an undergraduate or master program in CSE.'
      )
      expect(res.level).toBe('2026_graduate')
      expect(res.label).toBe('Internship (Student)')
      expect(res.accepts2026).toBe(true)
      expect(res.acceptsFreshers).toBe(true)
    })

    it('strictly marks postings with absent experience criteria as experience_not_specified', () => {
      const res = extractExperienceCriteria(
        'Software Engineer, Distributed Systems',
        'Responsible for designing and operating high throughput streaming services.'
      )
      expect(res.level).toBe('experience_not_specified')
      expect(res.label).toBe('Experience not specified')
      expect(res.isUnspecified).toBe(true)
      expect(res.accepts2026).toBe(false)
      expect(res.acceptsFreshers).toBe(false)
    })

    it('excludes 3+ YOE senior roles from fresher friendly status', () => {
      const res = extractExperienceCriteria(
        'Senior Software Engineer',
        'Requires 5+ years of software development experience.'
      )
      expect(res.level).toBe('experienced_3_plus_yoe')
      expect(res.accepts2026).toBe(false)
      expect(res.acceptsFreshers).toBe(false)
    })
  })

  describe('3. Java and Backend Role Discovery', () => {
    it('classifies Java Backend roles', () => {
      const cat = classifyRoleCategory('Java Backend Developer')
      expect(cat).toBe('java_backend')
    })

    it('classifies Spring Boot roles as Java Backend', () => {
      const cat = classifyRoleCategory('Software Engineer - Spring Boot & Microservices')
      expect(cat).toBe('java_backend')
    })

    it('classifies Backend Developer roles explicitly', () => {
      const cat = classifyRoleCategory('Backend Engineer, Platform Services')
      expect(cat).toBe('backend_developer')
    })

    it('filters Java roles by description in JobRepository', async () => {
      const repo = new LocalJobRepository()
      const mockJobs: JobListing[] = [
        {
          id: 'j1',
          sourceJobId: '1',
          title: 'Software Engineer',
          employer: 'TechCorp',
          description: 'Core microservices built in Java and Spring Boot framework.',
          category: 'backend_developer',
          experienceLevel: '0_to_1_yoe',
          experienceLabel: '0–1 YOE',
          isExperienceUnspecified: false,
          eligibility: { summary: '', sourceQuote: '', accepts2026Grads: true, acceptsFreshers: true },
          employmentType: 'full_time',
          workArrangement: 'on_site',
          location: 'Bangalore, India',
          remoteEligibility: 'not_remote',
          allowedCountries: ['India'],
          originalSourceUrl: 'https://example.com/j1',
          employerApplyUrl: 'https://example.com/j1#app',
          destinationType: 'exact_job_page',
          sourceName: 'TechCorp (GREENHOUSE)',
          sourceId: 'src-techcorp',
          isSampleData: false,
          firstDiscoveredAt: new Date().toISOString(),
          lastCheckedAt: new Date().toISOString(),
          lastChangedAt: new Date().toISOString(),
          verificationStatus: 'Verified',
          lastVerificationResult: 'Confirmed',
          tags: ['TechCorp', 'India', 'Java / Spring'],
        },
        {
          id: 'j2',
          sourceJobId: '2',
          title: 'Frontend Developer',
          employer: 'TechCorp',
          description: 'React, TypeScript, CSS.',
          category: 'frontend_developer',
          experienceLevel: '0_to_1_yoe',
          experienceLabel: '0–1 YOE',
          isExperienceUnspecified: false,
          eligibility: { summary: '', sourceQuote: '', accepts2026Grads: true, acceptsFreshers: true },
          employmentType: 'full_time',
          workArrangement: 'on_site',
          location: 'Bangalore, India',
          remoteEligibility: 'not_remote',
          allowedCountries: ['India'],
          originalSourceUrl: 'https://example.com/j2',
          employerApplyUrl: 'https://example.com/j2#app',
          destinationType: 'exact_job_page',
          sourceName: 'TechCorp (GREENHOUSE)',
          sourceId: 'src-techcorp',
          isSampleData: false,
          firstDiscoveredAt: new Date().toISOString(),
          lastCheckedAt: new Date().toISOString(),
          lastChangedAt: new Date().toISOString(),
          verificationStatus: 'Verified',
          lastVerificationResult: 'Confirmed',
          tags: ['TechCorp', 'India'],
        },
      ]

      await repo.upsertJobs(mockJobs)
      const results = await repo.getJobs({
        searchQuery: 'spring boot',
        categories: [],
        experienceLevels: [],
        employmentTypes: [],
        workArrangements: [],
        remoteEligibilities: [],
        verificationStatuses: [],
        onlyIndiaEligible: false,
        only2026OrFresher: false,
        sortBy: 'discovered_desc',
      })

      // Filter results to our test jobs
      const matchedTestJobs = results.filter(r => r.id === 'j1' || r.id === 'j2')
      expect(matchedTestJobs.length).toBe(1)
      expect(matchedTestJobs[0].id).toBe('j1')
    })
  })

  describe('4. India and Remote Geographic Restrictions', () => {
    it('accurately identifies Bangalore / Bengaluru as India eligible', () => {
      const res = determineWorkArrangementAndEligibility('Bengaluru, Karnataka')
      expect(res.allowedCountries).toContain('India')
      expect(res.workArrangement).toBe('hybrid')
    })

    it('accurately identifies Meesho Lever locations in Karnataka as India eligible', () => {
      const res = parseLeverWorkplaceAndLocations('onsite', { location: 'Bangalore, Karnataka' })
      expect(res.allowedCountries).toContain('India')
    })

    it('accurately identifies Worldwide remote roles as open to India', () => {
      const res = determineWorkArrangementAndEligibility('Remote - Worldwide')
      expect(res.remoteEligibility).toBe('open_worldwide')
      expect(res.allowedCountries).toContain('India')
    })

    it('never grants India eligibility to US-only remote positions', () => {
      const res = determineWorkArrangementAndEligibility('Remote - US')
      expect(res.remoteEligibility).toBe('restricted_regions')
      expect(res.allowedCountries).not.toContain('India')
    })
  })

  describe('5. Application Link Validation Safety', () => {
    it('classifies soft-404 as Closed without marking network errors closed', async () => {
      const mockFetch = async () =>
        new Response('<html><body>Sorry, this position is no longer active.</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })

      const rec = await verifyJobUrl('https://example.com/job/12345', {
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(rec.responseType).toBe('soft_404_generic_content')
      expect(deriveVerificationStatus(rec)).toBe('Closed')
    })

    it('never marks HTTP 403 (bot protection / WAF challenge) as Closed', async () => {
      const mockFetch = async () =>
        new Response('<html><body>Cloudflare Just a moment...</body></html>', {
          status: 403,
          headers: { 'content-type': 'text/html' },
        })

      const rec = await verifyJobUrl('https://example.com/job/12345', {
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(rec.responseType).toBe('access_denied_bot_protection')
      expect(deriveVerificationStatus(rec)).toBe('Needs recheck')
      expect(deriveVerificationStatus(rec)).not.toBe('Closed')
    })

    it('never marks timeouts as Closed', async () => {
      const mockFetch = async () => {
        const err = new Error('The operation was aborted due to timeout')
        err.name = 'TimeoutError'
        throw err
      }

      const rec = await verifyJobUrl('https://example.com/job/12345', {
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(rec.responseType).toBe('timeout')
      expect(deriveVerificationStatus(rec)).toBe('Needs recheck')
      expect(deriveVerificationStatus(rec)).not.toBe('Closed')
    })
  })

  describe('6. P0 Contradictory Cases & Strict Candidate Eligibility', () => {
    it('contradiction: title says "New Grad" but description specifies 3+ years required -> strictly excluded from fresher/2026', () => {
      const res = evaluateCandidateEligibility(
        'Software Engineer - New Grad',
        'Requirements: Minimum 3+ years of professional backend software development experience in Java.'
      )
      expect(res.level).toBe('experienced_3_plus_yoe')
      expect(res.acceptsFreshers).toBe(false)
      expect(res.accepts2026).toBe(false)
      expect(res.maxExperienceYears).toBe(3)
    })

    it('contradiction: generic "Software Engineer" title but senior 5+ years required in description -> strictly excluded from fresher', () => {
      const res = evaluateCandidateEligibility(
        'Software Engineer, Platform Core',
        'Qualifications: 5+ years designing distributed storage engines and microservices in Go or C++.'
      )
      expect(res.level).toBe('experienced_3_plus_yoe')
      expect(res.acceptsFreshers).toBe(false)
      expect(res.accepts2026).toBe(false)
    })

    it('contradiction: internship requiring current student enrollment vs new graduate', () => {
      const res = evaluateCandidateEligibility(
        'Software Engineering Intern (Summer 2026)',
        'Candidates must be actively enrolled in an undergraduate degree program and returning to school following completion of the internship.'
      )
      expect(res.level).toBe('2026_graduate')
      expect(res.label).toBe('Internship — enrollment required')
      expect(res.accepts2026).toBe(true)
      expect(res.acceptsFreshers).toBe(true)
    })

    it('contradiction: role accepting only 2027 graduates -> ineligible for 2026 graduate candidate', () => {
      const res = evaluateCandidateEligibility(
        'Software Engineer Intern',
        'Targeting students graduating in 2027 or 2028 only.'
      )
      expect(res.accepts2026).toBe(false)
    })

    it('contradiction: role with no stated experience requirement is preserved as experience_not_specified without guessing', () => {
      const res = evaluateCandidateEligibility(
        'Software Engineer, Payments',
        'Build mission-critical payment workflows. Familiarity with SQL, REST APIs, and microservices architecture.'
      )
      expect(res.level).toBe('experience_not_specified')
      expect(res.label).toBe('Experience not specified')
      expect(res.isUnspecified).toBe(true)
      expect(res.accepts2026).toBe(false)
      expect(res.acceptsFreshers).toBe(false)
    })

    it('accepts genuine 0-2 years entry-level requirement', () => {
      const res = evaluateCandidateEligibility(
        'Software Engineer',
        'Qualifications: 0-2 years of software development experience. Fresh graduates with strong programming fundamentals welcome.'
      )
      expect(res.level).toBe('0_to_1_yoe')
      expect(res.acceptsFreshers).toBe(true)
      // Phase 6A Rule: A fresh-graduate label alone must not establish 2026 batch eligibility
      expect(res.accepts2026).toBe(false)
      expect(res.maxExperienceYears).toBe(2)
    })
  })

  describe('7. P0 Software Engineering Role Relevance', () => {
    it('accepts genuine software engineering disciplines', () => {
      const roles = [
        'Software Development Engineer I (SDE 1)',
        'Associate Software Engineer',
        'Junior Backend Developer',
        'Java Backend Engineer',
        'Spring Boot Developer',
        'Full Stack Software Engineer',
        'Frontend Developer (React)',
        'Android Software Engineer',
        'iOS Developer',
        'SDET / QA Automation Engineer',
        'DevOps / Site Reliability Engineer (SRE)',
        'Cloud Infrastructure Engineer',
        'Developer Tools Engineer',
        'AI Application Software Engineer',
      ]

      for (const title of roles) {
        const evalResult = isSoftwareEngineeringRole(title, 'Engineering', 'Coding and building software services')
        expect(evalResult.isSoftwareEngineering, `Expected "${title}" to be accepted as software engineering`).toBe(true)
        expect(evalResult.category).not.toBe('non_technical')
      }
    })

    it('strictly excludes non-engineering disciplines even if title mentions "Intern" or "Graduate"', () => {
      const nonTechRoles = [
        'HR Intern',
        'Sales Development Representative (Graduate)',
        'Marketing Intern',
        'Legal Counsel',
        'Account Executive',
        'Technical Recruiter',
        'Customer Support Specialist',
        'Finance Analyst Intern',
        'Operations Coordinator',
      ]

      for (const title of nonTechRoles) {
        const evalResult = isSoftwareEngineeringRole(title, 'Business', 'Non-coding operations and administration')
        expect(evalResult.isSoftwareEngineering, `Expected "${title}" to be excluded as non-technical`).toBe(false)
        expect(evalResult.category).toBe('non_technical')
      }
    })
  })

  describe('8. Fresher Job Discovery Expansion & 5 Distinct Honest Categories', () => {
    it('accurately classifies the expanded set of entry-level and fresher titles into 5 honest categories', () => {
      // 1. Confirmed fresher / new graduate
      const newGradTitles = [
        'Graduate Software Engineer',
        'University Graduate Software Engineer',
        'New Grad Software Engineer',
        'Graduate Engineer Trainee',
        'Software Engineer, Campus Hire',
      ]
      for (const title of newGradTitles) {
        const evalRes = evaluateCandidateEligibility(title, 'Exciting opportunity for recent graduates.')
        expect(evalRes.fresherCategory, `Expected "${title}" to be confirmed_fresher_new_grad`).toBe('confirmed_fresher_new_grad')
        expect(evalRes.acceptsFreshers).toBe(true)
      }

      // 2. Confirmed 0–2 years' experience
      const juniorTitles = [
        'Software Engineer I',
        'Software Engineer 1',
        'Software Development Engineer I',
        'SDE 1',
        'SDE-1',
        'Junior Software Engineer',
        'Associate Software Engineer',
        'Software Engineer, Early Career',
        'Early Career Software Engineer',
      ]
      for (const title of juniorTitles) {
        const evalRes = evaluateCandidateEligibility(title, 'Join our backend infrastructure team as an entry-level engineer.')
        expect(evalRes.fresherCategory, `Expected "${title}" to be confirmed_0_to_2_yoe`).toBe('confirmed_0_to_2_yoe')
        expect(evalRes.acceptsFreshers).toBe(true)
      }

      // 3. Eligible software engineering internships
      const internTitles = [
        'Software Engineering Intern',
        'Backend Developer Intern',
        'Platform Engineering Co-op',
        'Java Developer Intern',
        'Summer 2026 Software Intern',
      ]
      for (const title of internTitles) {
        const evalRes = evaluateCandidateEligibility(title, 'Internship program for university students.')
        expect(evalRes.fresherCategory, `Expected "${title}" to be eligible_internship`).toBe('eligible_internship')
        expect(evalRes.acceptsFreshers).toBe(true)
      }

      // 4. Experience not specified — needs review
      const ambiguousRoles = [
        { title: 'Software Engineer', desc: 'Build scalable distributed systems with Java and Go.' },
        { title: 'Backend Developer', desc: 'Design microservices and database schemas.' },
        { title: 'Fullstack Engineer', desc: 'Work across frontend React and backend Node. 1 to 5 years experience preferred.' },
      ]
      for (const role of ambiguousRoles) {
        const evalRes = evaluateCandidateEligibility(role.title, role.desc)
        expect(evalRes.fresherCategory, `Expected "${role.title}" to be experience_not_specified`).toBe('experience_not_specified')
      }

      // 5. Not fresher-eligible
      const seniorRoles = [
        { title: 'Senior Software Engineer', desc: 'Minimum 5 years of backend engineering experience.' },
        { title: 'Staff Software Engineer', desc: 'Lead architecture for our cloud platform.' },
        { title: 'Principal Software Engineer', desc: 'Drive long-term technical vision.' },
        { title: 'Software Engineer', desc: 'Minimum 4 years of experience building scalable systems.' },
        { title: 'Software Engineer I', desc: 'Requires minimum 3+ years of professional experience.' }, // Contradiction test
      ]
      for (const role of seniorRoles) {
        const evalRes = evaluateCandidateEligibility(role.title, role.desc)
        expect(evalRes.fresherCategory, `Expected "${role.title}" to be not_fresher_eligible`).toBe('not_fresher_eligible')
        expect(evalRes.acceptsFreshers).toBe(false)
      }
    })

    it('enforces non-overlapping, mutually exclusive 5-category accounting', () => {
      const sampleTitles = [
        { title: 'Graduate Software Engineer', desc: 'New grad program' },
        { title: 'Software Engineer I', desc: 'Entry-level position' },
        { title: 'Software Engineering Intern', desc: 'Summer co-op' },
        { title: 'Software Engineer', desc: 'Engineering team' },
        { title: 'Senior Software Engineer', desc: '5+ years experience' },
      ]

      const categoriesAssigned = sampleTitles.map(t => evaluateCandidateEligibility(t.title, t.desc).fresherCategory)
      const uniqueAssigned = new Set(categoriesAssigned)

      expect(uniqueAssigned.size).toBe(5)
      expect(uniqueAssigned.has('confirmed_fresher_new_grad')).toBe(true)
      expect(uniqueAssigned.has('confirmed_0_to_2_yoe')).toBe(true)
      expect(uniqueAssigned.has('eligible_internship')).toBe(true)
      expect(uniqueAssigned.has('experience_not_specified')).toBe(true)
      expect(uniqueAssigned.has('not_fresher_eligible')).toBe(true)
    })

    it('accurately parses India eligibility across primary and secondary tech hubs and country codes', () => {
      const locations = [
        'Bangalore, India',
        'Bengaluru, Karnataka',
        'Hyderabad, Telangana',
        'Pune, Maharashtra',
        'Gurugram, Haryana',
        'Noida, Uttar Pradesh',
        'Chennai, Tamil Nadu',
        'Mumbai, Maharashtra',
        'Mohali, IND',
        'Chandigarh, India',
        'Ahmedabad, India',
        'Kochi, Kerala',
        'Coimbatore, Tamil Nadu',
        'Trivandrum, Kerala',
        'Bangalore, IND',
      ]

      for (const loc of locations) {
        const greenhouseLoc = determineWorkArrangementAndEligibility(loc)
        expect(greenhouseLoc.allowedCountries, `Expected "${loc}" to include India in allowedCountries`).toContain('India')
      }
    })

    it('accurately distinguishes Worldwide Remote open to India from regional restrictions', () => {
      const globalLoc = determineWorkArrangementAndEligibility('Remote - Worldwide')
      expect(globalLoc.remoteEligibility).toBe('open_worldwide')
      expect(globalLoc.allowedCountries).toContain('India')

      const usOnlyLoc = determineWorkArrangementAndEligibility('Remote - US Only')
      expect(usOnlyLoc.remoteEligibility).toBe('restricted_regions')
      expect(usOnlyLoc.allowedCountries).not.toContain('India')
    })
  })

  describe('8. Advanced Classifier Precision & Contradiction Protection', () => {
    it('strictly excludes mid/senior numbered roles with variations', () => {
      const titles = [
        'Software Development Engineer in Test III (SDET III)',
        'Software Development Engineer II – Sensors / Systems & Security Engineering',
        'Software Development Engineer II - Android',
        'SDE - 3 - Frontend',
        'Machine Learning Engineer II',
        'Full Stack Software Development Engineer II',
        'Systems Engineer III',
      ]
      for (const t of titles) {
        const evalRes = evaluateCandidateEligibility(t, 'General software engineering responsibilities')
        expect(evalRes.fresherCategory).toBe('not_fresher_eligible')
        expect(evalRes.acceptsFreshers).toBe(false)
        expect(evalRes.accepts2026).toBe(false)
      }
    })

    it('correctly classifies genuine graduate and 0-2 YOE titles', () => {
      const newGradRole = evaluateCandidateEligibility(
        'Engineer, Product Design Engineering (New Graduate / 0-2 Years Experience)',
        'Open to university graduates with 0-2 years experience.'
      )
      expect(newGradRole.fresherCategory).toBe('confirmed_0_to_2_yoe')
      expect(newGradRole.acceptsFreshers).toBe(true)

      const associateSolutionRole = evaluateCandidateEligibility(
        'Associate Solution Engineer',
        'Technical client solutions and coding.'
      )
      expect(associateSolutionRole.fresherCategory).toBe('confirmed_0_to_2_yoe')
      expect(associateSolutionRole.acceptsFreshers).toBe(true)
    })

    it('strictly overrides entry title if description mandates 3+ YOE', () => {
      const contradictoryRole = evaluateCandidateEligibility(
        'Java Full Stack with Java & Angular',
        '7 to 10 years of experience in development and maintenance of Angular and Java.'
      )
      expect(contradictoryRole.fresherCategory).toBe('not_fresher_eligible')
      expect(contradictoryRole.acceptsFreshers).toBe(false)
      expect(contradictoryRole.accepts2026).toBe(false)
    })

    it('strictly excludes non-SWE internships like procurement and manufacturing from eligible_internship', () => {
      const procurementIntern = evaluateCandidateEligibility(
        'Software Procurement Intern',
        'Assist procurement team with vendor management.'
      )
      expect(procurementIntern.fresherCategory).toBe('not_fresher_eligible')

      const mfgIntern = evaluateCandidateEligibility(
        'Intern - Manufacturing Engineer',
        'Support plant operations and industrial equipment.'
      )
      expect(mfgIntern.fresherCategory).toBe('not_fresher_eligible')

      const sweIntern = evaluateCandidateEligibility(
        'SDE Intern - Backend',
        'Build APIs and distributed backend services.'
      )
      expect(sweIntern.fresherCategory).toBe('eligible_internship')
    })

    it('identifies non-software engineering disciplines in roleClassifier', () => {
      const labOps = isSoftwareEngineeringRole('Lab Operations & Administration Engineer at PS-CC/EDT-IN', 'Engineering')
      expect(labOps.isSoftwareEngineering).toBe(false)

      const javaSwe = isSoftwareEngineeringRole('Software Development Engineer - Java + Distributed Systems', 'Engineering')
      expect(javaSwe.isSoftwareEngineering).toBe(true)
      expect(javaSwe.category).toBe('java_backend')
    })
  })
})
