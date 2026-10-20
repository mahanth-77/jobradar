import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const manifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf8'))
const active = jobs.filter(j => j.verificationStatus !== 'Closed')

console.log('Total jobs:', jobs.length)
console.log('Active jobs:', active.length)
console.log('Manifest activeVerifiedCount:', manifest.activeVerifiedCount)
console.log('Manifest confirmedClosedCount:', manifest.confirmedClosedCount)
console.log('Manifest targetEligibleFeedCount:', manifest.eligibilityAccounting.targetEligibleFeedCount)
console.log('Manifest breakdown sum (54+73+193+821):', 
  manifest.eligibilityAccounting.confirmedFresherNewGrad +
  manifest.eligibilityAccounting.confirmed0to2Yoe +
  manifest.eligibilityAccounting.relevantInternships +
  manifest.eligibilityAccounting.experienceUnspecified
)
console.log('Manifest excludedOver2Yoe:', manifest.eligibilityAccounting.excludedOver2Yoe)
console.log('Manifest manualReview:', manifest.eligibilityAccounting.manualReview)
console.log('Manifest sum of all categories:', 
  manifest.eligibilityAccounting.targetEligibleFeedCount +
  manifest.eligibilityAccounting.excludedOver2Yoe +
  manifest.eligibilityAccounting.manualReview
)

// UI Filter
const uiTargetJobs = active.filter(j => {
  if (j.experienceLevel === 'experienced_3_plus_yoe') return false
  if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) return false
  if (j.fresherCategory === 'not_fresher_eligible') return false
  return true
})
console.log('DiscoverView UI target count:', uiTargetJobs.length)
console.log('Difference (UI - Manifest Target):', uiTargetJobs.length - manifest.eligibilityAccounting.targetEligibleFeedCount)
