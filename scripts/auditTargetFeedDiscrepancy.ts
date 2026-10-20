import * as fs from 'node:fs'
import { execSync } from 'node:child_process'
import {
  evaluateCandidateEligibility,
  getStrictEligibilityLabel,
  isIndiaEligible,
  classifyJobFresherCategory,
} from '../src/services/verification/eligibilityClassifier'
import type { JobListing } from '../src/types/job'

interface CategoryBreakdown {
  confirmedFresherNewGrad: JobListing[]
  confirmed0to2Yoe: JobListing[]
  experienceUnspecified: JobListing[]
  relevantInternships: JobListing[]
  excludedOver2Yoe: JobListing[]
  closedJobs: JobListing[]
  manualReviewJobs: JobListing[]
}

function auditCurrentCatalog() {
  console.log('=== AUDITING CURRENT CATALOG (public/data/latest-jobs.json) ===')
  const currentJobs: JobListing[] = JSON.parse(
    fs.readFileSync('public/data/latest-jobs.json', 'utf8')
  )

  console.log(`Total jobs in catalog: ${currentJobs.length}`)

  // Mutually exclusive buckets:
  // 1. Closed jobs (verificationStatus === 'Closed' or unreachable)
  // 2. Over 2 YOE (experienced_3_plus_yoe or maxExperienceYearsRequired > 2 or not_fresher_eligible)
  // 3. Relevant Internships (internship / eligible_internship)
  // 4. Confirmed fresher / new graduate (accepts2026 / freshers 0 YOE, GET)
  // 5. Confirmed 0-2 YOE (1-2 YOE, 0-1 YOE, confirmed_0_to_2_yoe)
  // 6. Experience-unspecified software jobs
  // 7. Manual review (ambiguous)

  const breakdown: CategoryBreakdown = {
    confirmedFresherNewGrad: [],
    confirmed0to2Yoe: [],
    experienceUnspecified: [],
    relevantInternships: [],
    excludedOver2Yoe: [],
    closedJobs: [],
    manualReviewJobs: [],
  }

  for (const job of currentJobs) {
    const isClosed =
      job.verificationStatus === 'Closed' ||
      job.destinationType === 'unreachable' ||
      job.applyDestinationType === 'unreachable'

    if (isClosed) {
      breakdown.closedJobs.push(job)
      continue
    }

    // Check manual review / ambiguous
    if (job.eligibility?.isAmbiguous || job.experienceLabel === 'Manual review') {
      breakdown.manualReviewJobs.push(job)
      continue
    }

    // Check over 2 YOE:
    // Any role requiring > 2 years of experience or classified as not_fresher_eligible / experienced_3_plus_yoe
    const isOver2Yoe =
      job.experienceLevel === 'experienced_3_plus_yoe' ||
      (job.eligibility?.maxExperienceYearsRequired !== undefined &&
        job.eligibility.maxExperienceYearsRequired > 2) ||
      job.fresherCategory === 'not_fresher_eligible'

    if (isOver2Yoe) {
      breakdown.excludedOver2Yoe.push(job)
      continue
    }

    // Check relevant internships
    const isInternship =
      job.employmentType === 'internship' ||
      job.fresherCategory === 'eligible_internship' ||
      /\b(?:intern|internship|co-op)\b/i.test(job.title || '')

    if (isInternship) {
      breakdown.relevantInternships.push(job)
      continue
    }

    // Check confirmed fresher / 2026 grad
    const isConfirmedFresher =
      job.fresherCategory === 'confirmed_fresher_new_grad' ||
      job.experienceLabel === 'Confirmed fresher/new-grad' ||
      job.experienceLevel === '2026_graduate' ||
      job.experienceLevel === 'fresher_0_yoe'

    if (isConfirmedFresher) {
      breakdown.confirmedFresherNewGrad.push(job)
      continue
    }

    // Check confirmed 0-2 YOE
    const is0to2Yoe =
      job.fresherCategory === 'confirmed_0_to_2_yoe' ||
      job.experienceLevel === '0_to_1_yoe' ||
      job.experienceLevel === '1_to_2_yoe' ||
      job.experienceLabel === 'Early-career — experience required'

    if (is0to2Yoe) {
      breakdown.confirmed0to2Yoe.push(job)
      continue
    }

    // Check experience unspecified
    const isUnspecified =
      job.isExperienceUnspecified ||
      job.fresherCategory === 'experience_not_specified' ||
      job.experienceLevel === 'experience_not_specified' ||
      job.experienceLabel === 'Experience not specified'

    if (isUnspecified) {
      breakdown.experienceUnspecified.push(job)
      continue
    }

    // Fallback if not matched
    breakdown.manualReviewJobs.push(job)
  }

  console.log('\n--- MUTUALLY EXCLUSIVE BREAKDOWN OF CURRENT CATALOG (6,962 JOBS) ---')
  console.log(`1. Closed jobs: ${breakdown.closedJobs.length}`)
  console.log(`2. Explicitly excluded (>2 YOE): ${breakdown.excludedOver2Yoe.length}`)
  console.log(`3. Relevant Internships: ${breakdown.relevantInternships.length}`)
  console.log(`4. Confirmed fresher / new graduate: ${breakdown.confirmedFresherNewGrad.length}`)
  console.log(`5. Confirmed 0–2 YOE: ${breakdown.confirmed0to2Yoe.length}`)
  console.log(`6. Experience-unspecified software jobs: ${breakdown.experienceUnspecified.length}`)
  console.log(`7. Manual review jobs: ${breakdown.manualReviewJobs.length}`)

  const totalSum =
    breakdown.closedJobs.length +
    breakdown.excludedOver2Yoe.length +
    breakdown.relevantInternships.length +
    breakdown.confirmedFresherNewGrad.length +
    breakdown.confirmed0to2Yoe.length +
    breakdown.experienceUnspecified.length +
    breakdown.manualReviewJobs.length

  console.log(`\nSum of all categories: ${totalSum} (Matches total ${currentJobs.length}: ${totalSum === currentJobs.length})`)

  const activeSum = totalSum - breakdown.closedJobs.length
  console.log(`Total Active Verified: ${activeSum} (Matches manifest 4,111: ${activeSum === 4111})`)

  // Target feed = Confirmed fresher + Confirmed 0-2 YOE + Relevant Internships + Experience-unspecified (unconfirmed)
  const targetFeedTotal =
    breakdown.confirmedFresherNewGrad.length +
    breakdown.confirmed0to2Yoe.length +
    breakdown.relevantInternships.length +
    breakdown.experienceUnspecified.length

  console.log(`\nTARGET FEED TOTAL (Categories 3 + 4 + 5 + 6): ${targetFeedTotal}`)

  // Also check India eligibility among target feed
  const targetFeedJobs = [
    ...breakdown.confirmedFresherNewGrad,
    ...breakdown.confirmed0to2Yoe,
    ...breakdown.relevantInternships,
    ...breakdown.experienceUnspecified,
  ]
  const targetIndiaEligible = targetFeedJobs.filter(j => isIndiaEligible(j))
  console.log(`Target feed India-eligible: ${targetIndiaEligible.length}`)
}

function investigateHistoricalCommits() {
  console.log('\n=== INVESTIGATING HISTORICAL COMMITS ===')
  const commits = ['287cce5', 'c49dea8', 'b45df79', 'bc22a1e', '34ceb87', '1fb40da', 'bff7c1d', '281523e']

  for (const c of commits) {
    try {
      const showCmd = `git show ${c}:public/data/latest-jobs.json`
      const raw = execSync(showCmd, { maxBuffer: 120 * 1024 * 1024 }).toString()
      const jobs: JobListing[] = JSON.parse(raw)
      const active = jobs.filter(j => j.verificationStatus !== 'Closed')
      
      // Let's see how many were classified as >2 YOE in each commit:
      const over2 = active.filter(j => 
        j.experienceLevel === 'experienced_3_plus_yoe' ||
        (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) ||
        j.fresherCategory === 'not_fresher_eligible'
      )
      const targetEligible = active.length - over2.length

      // Check how many were labeled non-senior in older schema
      const oldNonSenior = active.filter(j => j.experienceLevel !== 'experienced_3_plus_yoe')

      console.log(`Commit ${c.padEnd(8)} | Total: ${jobs.length} | Active: ${active.length} | Over2YOE: ${over2.length} | TargetEligible: ${targetEligible} | Non-Senior: ${oldNonSenior.length}`)
    } catch (err: any) {
      console.log(`Commit ${c}: error - ${err.message?.slice(0, 100)}`)
    }
  }
}

auditCurrentCatalog()
investigateHistoricalCommits()
