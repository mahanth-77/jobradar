import * as fs from 'node:fs'
import { execSync } from 'node:child_process'
import type { JobListing } from '../src/types/job'

function getCategory(job: JobListing): string {
  if (job.verificationStatus === 'Closed' || job.destinationType === 'unreachable' || job.applyDestinationType === 'unreachable') {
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

// 1. Load Phase 2 catalog from git
console.log('Loading Phase 2 catalog from git 281523e...')
const phase2Raw = execSync('git show 281523e:public/data/latest-jobs.json', { maxBuffer: 100 * 1024 * 1024 }).toString('utf8')
const jobsP2: JobListing[] = JSON.parse(phase2Raw)
const activeP2 = jobsP2.filter(j => j.verificationStatus !== 'Closed')
console.log(`Phase 2 Active: ${activeP2.length}`)

// Loose filter on Phase 2
const looseP2 = activeP2.filter(j => j.experienceLevel !== 'experienced_3_plus_yoe')
console.log(`Phase 2 Loose Non-Senior Count: ${looseP2.length}`)

// Category target on Phase 2
const targetP2 = activeP2.filter(j => {
  const cat = getCategory(j)
  return ['confirmed_fresher_new_grad', 'confirmed_0_to_2_yoe', 'eligible_internship', 'experience_not_specified'].includes(cat)
})
console.log(`Phase 2 Category Target Count: ${targetP2.length}`)
console.log(`Phase 2 Difference (Loose - Category Target): ${looseP2.length - targetP2.length}`)

// Discrepant records on Phase 2:
const targetP2Set = new Set(targetP2.map(j => j.id))
const diffP2 = looseP2.filter(j => !targetP2Set.has(j.id))
console.log(`Phase 2 Discrepant Records Count: ${diffP2.length}`)

fs.writeFileSync('scripts/phase2_discrepant.json', JSON.stringify(diffP2.map((j, i) => ({
  index: i + 1,
  id: j.id,
  employer: j.employer,
  title: j.title,
  verificationStatus: j.verificationStatus,
  experienceLevel: j.experienceLevel,
  fresherCategory: j.fresherCategory,
  maxRequiredExperience: j.eligibility?.maxExperienceYearsRequired ?? 'unspecified',
  internshipStatus: j.employmentType === 'internship' ? 'Internship' : 'Regular/Full-Time',
  category: getCategory(j),
  ambiguous: j.eligibility?.isAmbiguous,
  experienceLabel: j.experienceLabel
})), null, 2))
