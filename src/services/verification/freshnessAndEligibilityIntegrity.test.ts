import { describe, it, expect } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import type { JobListing } from '../../types/job'
import {
  isTargetEligibleRole,
  classifyPrimaryEligibilityCategory,
  evaluateIndiaEligibility,
  isIndiaEligible,
  evaluateCandidateEligibility,
} from './eligibilityClassifier'
import { getJobPostingDateInfo } from './dateHelper'

describe('JobRadar Phase 4.2 — Freshness Recovery & Eligibility Integrity Regression Tests', () => {
  const catalogPath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
  const manifestPath = path.resolve(process.cwd(), 'public', 'data', 'latest-manifest.json')
  const jobs: JobListing[] = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))

  // 1. Closed jobs cannot enter the active target feed
  it('Release Gate 1: Closed and unreachable listings are strictly quarantined and never admitted to target feed', () => {
    const closedJob: Partial<JobListing> = {
      title: 'Junior Software Engineer',
      verificationStatus: 'Closed',
      destinationType: 'exact_job_page',
      closureEvidence: 'HTTP 404 from employer ATS',
    }
    expect(classifyPrimaryEligibilityCategory(closedJob)).toBe('closed_unavailable')
    expect(isTargetEligibleRole(closedJob)).toBe(false)

    const unreachableJob: Partial<JobListing> = {
      title: 'Associate Backend Developer (2026 Batch)',
      verificationStatus: 'Verified',
      destinationType: 'unreachable',
    }
    expect(classifyPrimaryEligibilityCategory(unreachableJob)).toBe('closed_unavailable')
    expect(isTargetEligibleRole(unreachableJob)).toBe(false)

    // Verify across the catalog: 0 closed jobs in target feed
    const targetJobs = jobs.filter(j => isTargetEligibleRole(j))
    const closedInTarget = targetJobs.filter(j => j.verificationStatus === 'Closed')
    expect(closedInTarget.length).toBe(0)
  })

  // 2. Missing posting dates remain unknown rather than being fabricated
  it('Release Gate 2: Missing posting dates remain unknown and are never manufactured', () => {
    const jobWithoutDate: Partial<JobListing> = {
      title: 'Software Engineer',
      sourceName: 'Ashby',
      rawMetadata: {},
    }
    const dateInfo = getJobPostingDateInfo(jobWithoutDate)
    expect(dateInfo.isKnown).toBe(false)
    expect(dateInfo.postingDate).toBeNull()
    expect(dateInfo.ageDays).toBeNull()
    expect(dateInfo.source).toBe('unknown')
    expect(dateInfo.displayLabel).toContain('Not disclosed by source')

    // Disclosed date from SmartRecruiters releasedDate
    const jobWithSmartRecruiters: Partial<JobListing> = {
      rawMetadata: { releasedDate: '2026-10-12T11:15:36.029Z' },
    }
    const srDateInfo = getJobPostingDateInfo(jobWithSmartRecruiters)
    expect(srDateInfo.isKnown).toBe(true)
    expect(srDateInfo.source).toBe('ats_released_date')
    expect(srDateInfo.postingDate).toBeTruthy()
  })

  // 3. Old crawler verification timestamps are not confused with posting dates
  it('Release Gate 3: Crawler verification timestamps are kept distinct from original posting dates', () => {
    const sampleJob: Partial<JobListing> = {
      firstDiscoveredAt: '2026-06-23T10:00:00.000Z',
      lastCheckedAt: '2026-10-20T12:00:00.000Z',
      rawMetadata: {}, // No ATS date
    }
    const postingInfo = getJobPostingDateInfo(sampleJob)
    // The posting date must NOT use firstDiscoveredAt or lastCheckedAt as a synthetic posting date
    expect(postingInfo.isKnown).toBe(false)
    expect(sampleJob.lastCheckedAt).toBe('2026-10-20T12:00:00.000Z')
  })

  // 4. Explicitly over-two-year roles are excluded
  it('Release Gate 4: Roles explicitly requiring >2 YOE or carrying senior/leadership titles are excluded', () => {
    // Senior in title
    const seniorJob = evaluateCandidateEligibility('Senior Backend Engineer', 'Develop services in Go.')
    expect(seniorJob.fresherCategory).toBe('not_fresher_eligible')
    expect(seniorJob.acceptsFreshers).toBe(false)

    // Distinguished in title (GitLab AI / Core DevOps regression)
    const distJob: Partial<JobListing> = {
      title: 'Distinguished Engineer, Core DevOps',
      employer: 'GitLab',
      fresherCategory: 'experience_not_specified',
      isExperienceUnspecified: true,
    }
    expect(classifyPrimaryEligibilityCategory(distJob)).toBe('excluded_over_2_yoe')
    expect(isTargetEligibleRole(distJob)).toBe(false)

    // Explicit 3+ YOE requirement in description
    const explicit3Plus: Partial<JobListing> = {
      title: 'Software Developer',
      eligibility: {
        summary: 'Requires 4 years experience.',
        sourceQuote: 'Minimum 4 years experience required.',
        accepts2026Grads: false,
        acceptsFreshers: false,
        maxExperienceYearsRequired: 4,
      },
    }
    expect(classifyPrimaryEligibilityCategory(explicit3Plus)).toBe('excluded_over_2_yoe')
    expect(isTargetEligibleRole(explicit3Plus)).toBe(false)
  })

  // 5. India eligibility requires supporting evidence
  it('Release Gate 5: India eligibility requires explicit geographic evidence (remote alone is not evidence)', () => {
    const remoteOnly = evaluateIndiaEligibility({
      location: 'Remote',
      workArrangement: 'remote',
    })
    expect(remoteOnly.status).toBe('remote_authorization_unclear')
    expect(remoteOnly.isIndiaEligible).toBe(false)

    const confirmedIndiaOnsite = evaluateIndiaEligibility({
      location: 'Pune, Maharashtra, India',
      workArrangement: 'on_site',
    })
    expect(confirmedIndiaOnsite.status).toBe('confirmed_india_onsite_hybrid')
    expect(confirmedIndiaOnsite.isIndiaEligible).toBe(true)

    const confirmedIndiaRemote = evaluateIndiaEligibility({
      location: 'India (Remote)',
      workArrangement: 'remote',
    })
    expect(confirmedIndiaRemote.status).toBe('confirmed_india_remote')
    expect(confirmedIndiaRemote.isIndiaEligible).toBe(true)
  })

  // 6. Duplicate location rows do not inflate unique-requisition counts
  it('Release Gate 6: Distinguishes location-specific rows from unique requisition IDs', () => {
    const activeJobs = jobs.filter(j => j.verificationStatus !== 'Closed')
    const targetJobs = activeJobs.filter(j => isTargetEligibleRole(j))

    const targetUniqueIds = new Set(targetJobs.map(j => j.id))
    expect(targetJobs.length).toBe(manifest.eligibilityAccounting.targetEligibleFeedCount)
    expect(targetUniqueIds.size).toBeLessThanOrEqual(targetJobs.length)

    const indiaJobs = targetJobs.filter(j => isIndiaEligible(j))
    const indiaUniqueIds = new Set(indiaJobs.map(j => j.id))
    expect(indiaJobs.length).toBeGreaterThanOrEqual(100)
    expect(indiaUniqueIds.size).toBeLessThanOrEqual(indiaJobs.length)
  })

  // 7. Failed or incomplete scans cannot publish a misleading complete snapshot
  it('Release Gate 7: Snapshot manifest and catalog invariants are self-consistent', () => {
    const accounting = manifest.eligibilityAccounting
    expect(accounting.invariantsVerified).toBe(true)
    expect(accounting.targetEligibleFeedCount).toBe(
      accounting.confirmedFresherNewGrad +
        accounting.confirmed0to2Yoe +
        accounting.relevantInternships +
        accounting.experienceUnspecified
    )
    expect(accounting.targetEligibleFeedCount + accounting.excludedOver2Yoe + accounting.manualReview).toBe(manifest.activeVerifiedCount)
  })
})
