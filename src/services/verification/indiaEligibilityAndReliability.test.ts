import { describe, it, expect } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import type { JobListing } from '../../types/job'
import {
  evaluateIndiaEligibility,
  isIndiaEligible,
  isTargetEligibleRole,
  type IndiaEligibilityStatus,
} from './eligibilityClassifier'

describe('JobRadar Phase 4 — India Eligibility & Reliability Regression Suite', () => {
  describe('1. Six Mutually Exclusive India Eligibility Categories', () => {
    it('accurately identifies confirmed India on-site and hybrid roles', () => {
      const onsiteBangalore = evaluateIndiaEligibility({
        location: 'Bengaluru, Karnataka, India',
        workArrangement: 'on_site',
        remoteEligibility: 'not_remote',
      })
      expect(onsiteBangalore.status).toBe('confirmed_india_onsite_hybrid')
      expect(onsiteBangalore.isIndiaEligible).toBe(true)
      expect(onsiteBangalore.evidence).toContain('Office/work location verified in India')

      const hybridHyderabad = evaluateIndiaEligibility({
        location: 'Hyderabad, Telangana',
        workArrangement: 'hybrid',
        remoteEligibility: 'not_remote',
      })
      expect(hybridHyderabad.status).toBe('confirmed_india_onsite_hybrid')
      expect(hybridHyderabad.isIndiaEligible).toBe(true)

      const onsiteGurgaon = evaluateIndiaEligibility({
        location: 'Gurugram, Haryana, India',
        workArrangement: 'on_site',
      })
      expect(onsiteGurgaon.status).toBe('confirmed_india_onsite_hybrid')
      expect(onsiteGurgaon.isIndiaEligible).toBe(true)
    })

    it('accurately identifies confirmed India remote roles', () => {
      const explicitIndiaRemote = evaluateIndiaEligibility({
        location: 'India (Remote)',
        workArrangement: 'remote',
        remoteEligibility: 'india_only',
      })
      expect(explicitIndiaRemote.status).toBe('confirmed_india_remote')
      expect(explicitIndiaRemote.isIndiaEligible).toBe(true)

      const permittedIndiaRemote = evaluateIndiaEligibility({
        location: 'Remote',
        workArrangement: 'remote',
        allowedCountries: ['India'],
      })
      expect(permittedIndiaRemote.status).toBe('confirmed_india_remote')
      expect(permittedIndiaRemote.isIndiaEligible).toBe(true)

      const worldwideApacRemote = evaluateIndiaEligibility({
        location: 'Remote, Worldwide',
        workArrangement: 'remote',
        remoteEligibility: 'open_worldwide',
        allowedCountries: ['Worldwide', 'India'],
        allowedTimezones: ['APAC (Asia Pacific and Indian Ocean)', 'EMEA'],
      })
      expect(worldwideApacRemote.status).toBe('confirmed_india_remote')
      expect(worldwideApacRemote.isIndiaEligible).toBe(true)
    })

    it('never infers India eligibility merely because a job says "remote" without work-auth evidence', () => {
      const vagueWorldwideRemote = evaluateIndiaEligibility({
        location: 'Worldwide (Remote)',
        remoteEligibility: 'open_worldwide',
        workArrangement: 'remote',
      })
      expect(vagueWorldwideRemote.status).toBe('remote_authorization_unclear')
      expect(vagueWorldwideRemote.isIndiaEligible).toBe(false)
      expect(vagueWorldwideRemote.evidence).toContain('specific Indian work authorization')
      expect(vagueWorldwideRemote.uncertaintyNotes).toContain('cross-border hiring')

      const genericRemote = evaluateIndiaEligibility({
        location: 'Remote',
        workArrangement: 'remote',
      })
      expect(genericRemote.status).toBe('remote_authorization_unclear')
      expect(genericRemote.isIndiaEligible).toBe(false)
    })

    it('accurately flags explicitly restricted foreign roles and work authorization barriers', () => {
      const usOnly = evaluateIndiaEligibility({
        location: 'Remote (US Only)',
        workArrangement: 'remote',
        description: 'Must be authorized to work in the US without sponsorship.',
      })
      expect(usOnly.status).toBe('explicitly_restricted_foreign')
      expect(usOnly.isIndiaEligible).toBe(false)
      expect(usOnly.evidence).toContain('Explicit foreign country or work authorization restriction')

      const securityClearance = evaluateIndiaEligibility({
        location: 'Washington, DC',
        title: 'Software Engineer - Active Secret Clearance Required',
      })
      expect(securityClearance.status).toBe('explicitly_restricted_foreign')
      expect(securityClearance.isIndiaEligible).toBe(false)

      const foreignCountryList = evaluateIndiaEligibility({
        location: 'Remote',
        workArrangement: 'remote',
        allowedCountries: ['United States', 'Canada'],
      })
      expect(foreignCountryList.status).toBe('explicitly_restricted_foreign')
      expect(foreignCountryList.isIndiaEligible).toBe(false)
    })

    it('never classifies unknown or missing locations as India eligible', () => {
      const emptyLocation = evaluateIndiaEligibility({
        location: '',
      })
      expect(emptyLocation.status).toBe('global_location_unknown')
      expect(emptyLocation.isIndiaEligible).toBe(false)
      expect(emptyLocation.uncertaintyNotes).toContain('Location was not published')

      const unspecifiedLocation = evaluateIndiaEligibility({
        location: 'Unspecified',
      })
      expect(unspecifiedLocation.status).toBe('global_location_unknown')
      expect(unspecifiedLocation.isIndiaEligible).toBe(false)
    })

    it('accurately classifies international on-site/hybrid locations and ambiguous manual review cases', () => {
      const sfOnsite = evaluateIndiaEligibility({
        location: 'San Francisco, CA',
        workArrangement: 'on_site',
      })
      expect(sfOnsite.status).toBe('international_onsite_hybrid')
      expect(sfOnsite.isIndiaEligible).toBe(false)
      expect(sfOnsite.uncertaintyNotes).toContain('Requires candidate relocation')

      const londonHybrid = evaluateIndiaEligibility({
        location: 'London, United Kingdom',
        workArrangement: 'hybrid',
      })
      expect(londonHybrid.status).toBe('international_onsite_hybrid')
      expect(londonHybrid.isIndiaEligible).toBe(false)

      const ambiguousLocation = evaluateIndiaEligibility({
        location: 'Multiple Locations / Flexible',
      })
      expect(ambiguousLocation.status).toBe('manual_review')
      expect(ambiguousLocation.isIndiaEligible).toBe(false)
      expect(ambiguousLocation.uncertaintyNotes).toContain('Requires manual review')
    })
  })

  describe('2. Snapshot Catalog Accounting Invariants', () => {
    it('verifies exact 105 confirmed India roles and 1,036 foreign/unconfirmed roles in production target feed across 7 states', () => {
      const catalogPath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
      const jobs: JobListing[] = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
      const activeJobs = jobs.filter(j => j.verificationStatus !== 'Closed')
      const targetJobs = activeJobs.filter(j => isTargetEligibleRole(j))

      expect(targetJobs.length).toBe(1140)

      const counts: Record<IndiaEligibilityStatus, number> = {
        confirmed_india_onsite_hybrid: 0,
        confirmed_india_remote: 0,
        remote_authorization_unclear: 0,
        explicitly_restricted_foreign: 0,
        international_onsite_hybrid: 0,
        global_location_unknown: 0,
        manual_review: 0,
      }

      for (const job of targetJobs) {
        const result = evaluateIndiaEligibility(job)
        counts[result.status]++
        // Invariant: isIndiaEligible must match evaluateIndiaEligibility result
        expect(isIndiaEligible(job)).toBe(result.isIndiaEligible)
      }

      // Exact count verification from audit
      expect(counts.confirmed_india_onsite_hybrid).toBe(65)
      expect(counts.confirmed_india_remote).toBe(40)
      const confirmedIndiaTotal = counts.confirmed_india_onsite_hybrid + counts.confirmed_india_remote
      expect(confirmedIndiaTotal).toBe(105)

      expect(counts.explicitly_restricted_foreign).toBe(804)
      expect(counts.international_onsite_hybrid).toBe(231)
      expect(counts.remote_authorization_unclear).toBe(0)
      expect(counts.global_location_unknown).toBe(0)
      expect(counts.manual_review).toBe(0)

      const nonIndiaTotal =
        counts.explicitly_restricted_foreign +
        counts.international_onsite_hybrid +
        counts.remote_authorization_unclear +
        counts.global_location_unknown +
        counts.manual_review
      expect(nonIndiaTotal).toBe(1035)

      // 100% mutually exclusive and exhaustive sum
      expect(confirmedIndiaTotal + nonIndiaTotal).toBe(1140)
    })

    it('verifies 100% of target feed opportunities have direct exact_job_page destinations', () => {
      const catalogPath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
      const jobs: JobListing[] = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
      const targetJobs = jobs.filter(j => j.verificationStatus !== 'Closed' && isTargetEligibleRole(j))

      const directPages = targetJobs.filter(j => j.destinationType === 'exact_job_page')
      expect(directPages.length).toBe(targetJobs.length)
      expect(targetJobs.every(j => j.originalSourceUrl && j.originalSourceUrl.startsWith('http'))).toBe(true)
    })
  })
})
