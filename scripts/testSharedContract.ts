import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const manifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf8'))

export type PrimaryEligibilityCategory =
  | 'confirmed_fresher_new_grad'
  | 'confirmed_0_to_2_yoe'
  | 'eligible_internship'
  | 'experience_not_specified'
  | 'excluded_over_2_yoe'
  | 'manual_review'
  | 'closed_unavailable'

export function classifyPrimaryEligibilityCategory(job: Partial<JobListing>): PrimaryEligibilityCategory {
  if (
    job.verificationStatus === 'Closed' ||
    job.destinationType === 'unreachable' ||
    job.applyDestinationType === 'unreachable'
  ) {
    return 'closed_unavailable'
  }

  if (job.eligibility?.isAmbiguous || job.experienceLabel === 'Manual review') {
    return 'manual_review'
  }

  const isOver2 =
    job.experienceLevel === 'experienced_3_plus_yoe' ||
    (job.eligibility?.maxExperienceYearsRequired !== undefined && job.eligibility.maxExperienceYearsRequired > 2) ||
    job.fresherCategory === 'not_fresher_eligible'
  if (isOver2) {
    return 'excluded_over_2_yoe'
  }

  const isIntern =
    job.employmentType === 'internship' ||
    job.fresherCategory === 'eligible_internship' ||
    /\b(?:intern|internship|co-op)\b/i.test(job.title || '')
  if (isIntern) {
    return 'eligible_internship'
  }

  const isFresher =
    job.fresherCategory === 'confirmed_fresher_new_grad' ||
    job.experienceLabel === 'Confirmed fresher/new-grad' ||
    job.experienceLevel === '2026_graduate' ||
    job.experienceLevel === 'fresher_0_yoe'
  if (isFresher) {
    return 'confirmed_fresher_new_grad'
  }

  const is0to2 =
    job.fresherCategory === 'confirmed_0_to_2_yoe' ||
    job.experienceLevel === '0_to_1_yoe' ||
    job.experienceLevel === '1_to_2_yoe' ||
    job.experienceLabel === 'Early-career — experience required'
  if (is0to2) {
    return 'confirmed_0_to_2_yoe'
  }

  const isUnspec =
    job.isExperienceUnspecified ||
    job.fresherCategory === 'experience_not_specified' ||
    job.experienceLevel === 'experience_not_specified' ||
    job.experienceLabel === 'Experience not specified'
  if (isUnspec) {
    return 'experience_not_specified'
  }

  return 'manual_review'
}

export function isTargetEligibleRole(job: Partial<JobListing>): boolean {
  const category = classifyPrimaryEligibilityCategory(job)
  return (
    category === 'confirmed_fresher_new_grad' ||
    category === 'confirmed_0_to_2_yoe' ||
    category === 'eligible_internship' ||
    category === 'experience_not_specified'
  )
}

// Validation run
let countTarget = 0
let countFresher = 0
let count0to2 = 0
let countIntern = 0
let countUnspec = 0
let countOver2 = 0
let countManual = 0
let countClosed = 0

for (const job of jobs) {
  const cat = classifyPrimaryEligibilityCategory(job)
  const isTarget = isTargetEligibleRole(job)

  if (isTarget) countTarget++
  if (cat === 'confirmed_fresher_new_grad') countFresher++
  if (cat === 'confirmed_0_to_2_yoe') count0to2++
  if (cat === 'eligible_internship') countIntern++
  if (cat === 'experience_not_specified') countUnspec++
  if (cat === 'excluded_over_2_yoe') countOver2++
  if (cat === 'manual_review') countManual++
  if (cat === 'closed_unavailable') countClosed++
}

console.log('--- TEST SHARED CONTRACT ON CATALOG ---')
console.log('Target count:', countTarget)
console.log('Fresher count:', countFresher)
console.log('0-2 YOE count:', count0to2)
console.log('Intern count:', countIntern)
console.log('Unspecified count:', countUnspec)
console.log('Sum of 4 target categories:', countFresher + count0to2 + countIntern + countUnspec)
console.log('Excluded >2 YOE count:', countOver2)
console.log('Manual review count:', countManual)
console.log('Closed/unavailable count:', countClosed)
console.log('Total catalog accounted:', countTarget + countOver2 + countManual + countClosed)
console.log('Actual total jobs in catalog:', jobs.length)
console.log('Manifest target count matches?', countTarget === manifest.eligibilityAccounting.targetEligibleFeedCount)
console.log('Manifest active count matches?', countTarget + countOver2 + countManual === manifest.activeVerifiedCount)
console.log('Manifest closed count matches?', countClosed === manifest.confirmedClosedCount)
