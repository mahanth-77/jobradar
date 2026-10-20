import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'

interface Manifest {
  scanId: string
  totalRecords: number
  activeVerifiedCount: number
  confirmedClosedCount: number
  eligibilityAccounting: {
    targetEligibleFeedCount: number
    confirmedFresherNewGrad: number
    confirmed0to2Yoe: number
    relevantInternships: number
    experienceUnspecified: number
    excludedOver2Yoe: number
    manualReview: number
    confirmedClosed: number
    invariantsVerified: boolean
  }
}

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const manifest: Manifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf8'))

console.log('=== EXACT RECALCULATION ON SNAPSHOT: ' + manifest.scanId + ' ===')
const active = jobs.filter(j => j.verificationStatus !== 'Closed')
console.log('Total Active Jobs in snapshot:', active.length)

// 1. Mutually Exclusive Categories:
function classifyJob(j: JobListing) {
  if (j.verificationStatus === 'Closed' || j.destinationType === 'unreachable' || j.applyDestinationType === 'unreachable') {
    return 'closed_unavailable'
  }
  if (j.eligibility?.isAmbiguous || j.experienceLabel === 'Manual review') {
    return 'manual_review'
  }
  const isOver2 =
    j.experienceLevel === 'experienced_3_plus_yoe' ||
    (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) ||
    j.fresherCategory === 'not_fresher_eligible'
  if (isOver2) {
    return 'excluded_over_2_yoe'
  }
  const isIntern =
    j.employmentType === 'internship' ||
    j.fresherCategory === 'eligible_internship' ||
    /\b(?:intern|internship|co-op)\b/i.test(j.title || '')
  if (isIntern) {
    return 'eligible_internship'
  }
  const isFresher =
    j.fresherCategory === 'confirmed_fresher_new_grad' ||
    j.experienceLabel === 'Confirmed fresher/new-grad' ||
    j.experienceLevel === '2026_graduate' ||
    j.experienceLevel === 'fresher_0_yoe'
  if (isFresher) {
    return 'confirmed_fresher_new_grad'
  }
  const is0to2 =
    j.fresherCategory === 'confirmed_0_to_2_yoe' ||
    j.experienceLevel === '0_to_1_yoe' ||
    j.experienceLevel === '1_to_2_yoe' ||
    j.experienceLabel === 'Early-career — experience required'
  if (is0to2) {
    return 'confirmed_0_to_2_yoe'
  }
  const isUnspec =
    j.isExperienceUnspecified ||
    j.fresherCategory === 'experience_not_specified' ||
    j.experienceLevel === 'experience_not_specified' ||
    j.experienceLabel === 'Experience not specified'
  if (isUnspec) {
    return 'experience_not_specified'
  }
  return 'manual_review'
}

const catCounts: Record<string, number> = {}
for (const j of active) {
  const cat = classifyJob(j)
  catCounts[cat] = (catCounts[cat] || 0) + 1
}
console.log('\nMutually Exclusive Category Counts on Active Jobs:')
console.table(catCounts)

const targetCategories = ['confirmed_fresher_new_grad', 'confirmed_0_to_2_yoe', 'eligible_internship', 'experience_not_specified']
const targetJobs = active.filter(j => targetCategories.includes(classifyJob(j)))
const targetSet = new Set(targetJobs.map(j => j.id))

console.log('Worker Target Count (Sum of 4 categories):', targetJobs.length)

// 2. DiscoverView UI filter
const uiJobs = active.filter(j => {
  if (j.experienceLevel === 'experienced_3_plus_yoe') return false
  if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) return false
  if (j.fresherCategory === 'not_fresher_eligible') return false
  return true
})
console.log('DiscoverView UI filter count:', uiJobs.length)

// 3. Definition of 1,191 from Phase 2/3 report:
// Let's test the 4 buckets mentioned in Section 1 of phase-3 audit:
// experience_not_specified, 2026_graduate, 0_to_1_yoe (<=2), 1_to_2_yoe (<=2)
const sec1Jobs = active.filter(j => {
  if (j.experienceLevel === 'experience_not_specified') return true
  if (j.experienceLevel === '2026_graduate') return true
  if (j.experienceLevel === '0_to_1_yoe' && (j.eligibility?.maxExperienceYearsRequired ?? 0) <= 2) return true
  if (j.experienceLevel === '1_to_2_yoe' && (j.eligibility?.maxExperienceYearsRequired ?? 0) <= 2) return true
  return false
})
console.log('Section 1 formula on current snapshot:', sec1Jobs.length)

// 4. Also let's check non-senior filter (all experienceLevel !== experienced_3_plus_yoe)
const nonSenior = active.filter(j => j.experienceLevel !== 'experienced_3_plus_yoe')
console.log('All active non-senior (experienceLevel !== experienced_3_plus_yoe):', nonSenior.length)

// Now let's identify all discrepant records between:
// A) UI filter and Worker Target (22 records)
const uiDiscrepancies = uiJobs.filter(j => !targetSet.has(j.id))
console.log('\nRecords in UI filter but NOT in Worker Target:', uiDiscrepancies.length)

// B) Section 1 formula vs Worker Target
const sec1Discrepancies = sec1Jobs.filter(j => !targetSet.has(j.id))
console.log('Records in Section 1 formula but NOT in Worker Target:', sec1Discrepancies.length)
const inTargetNotInSec1 = targetJobs.filter(j => !sec1Jobs.some(s => s.id === j.id))
console.log('Records in Worker Target but NOT in Section 1 formula:', inTargetNotInSec1.length)

// C) Non-Senior vs Worker Target
const nonSeniorDiscrepancies = nonSenior.filter(j => !targetSet.has(j.id))
console.log('Records in Non-Senior but NOT in Worker Target:', nonSeniorDiscrepancies.length)
const inTargetNotInNonSenior = targetJobs.filter(j => !nonSenior.some(n => n.id === j.id))
console.log('Records in Worker Target but NOT in Non-Senior:', inTargetNotInNonSenior.length)

// Let's inspect the 22 UI discrepant records in detail:
console.log('\n=== THE 22 UI vs WORKER DISCREPANT RECORDS ===')
uiDiscrepancies.forEach((j, i) => {
  console.log(`[${i + 1}] ID: ${j.id} | Employer: ${j.employer} | Title: "${j.title}"`)
  console.log(`    ExpLevel: ${j.experienceLevel} | FresherCat: ${j.fresherCategory} | MaxExp: ${j.eligibility?.maxExperienceYearsRequired}`)
  console.log(`    isAmbiguous: ${j.eligibility?.isAmbiguous} | ExpLabel: "${j.experienceLabel}"`)
  console.log(`    Classified Category: ${classifyJob(j)}`)
})

// Save the complete set of discrepant records
const combinedDiscrepantIds = new Set([
  ...uiDiscrepancies.map(j => j.id),
  ...nonSeniorDiscrepancies.map(j => j.id),
  ...sec1Discrepancies.map(j => j.id)
])
console.log('\nTotal unique discrepant records identified across all comparisons:', combinedDiscrepantIds.size)

const detailedRecords = Array.from(combinedDiscrepantIds).map((id, index) => {
  const j = active.find(job => job.id === id)!
  const cat = classifyJob(j)
  const isIntern =
    j.employmentType === 'internship' ||
    j.fresherCategory === 'eligible_internship' ||
    /\b(?:intern|internship|co-op)\b/i.test(j.title || '')
  
  let reason = ''
  if (j.eligibility?.isAmbiguous) {
    reason = 'Flagged isAmbiguous (contradictory requirements). Excluded from target feed; assigned to manual_review.'
  } else if (j.experienceLabel === 'Manual review') {
    reason = 'experienceLabel is "Manual review" (unconfirmed qualifications). Excluded from target feed; assigned to manual_review.'
  } else if (j.fresherCategory === 'not_fresher_eligible') {
    reason = 'fresherCategory is "not_fresher_eligible" (job description explicitly requires >2 YOE). Excluded from target feed.'
  } else if (j.eligibility?.maxExperienceYearsRequired && j.eligibility.maxExperienceYearsRequired > 2) {
    reason = `maxExperienceYearsRequired is ${j.eligibility.maxExperienceYearsRequired} (>2 YOE threshold). Excluded from target feed.`
  } else {
    reason = 'Excluded from target feed by strict classifier.'
  }

  return {
    index: index + 1,
    jobId: j.id,
    employer: j.employer,
    title: j.title,
    verificationStatus: j.verificationStatus,
    experienceLevel: j.experienceLevel,
    fresherCategory: j.fresherCategory || 'unspecified',
    maxRequiredExperience: j.eligibility?.maxExperienceYearsRequired ?? 'unspecified',
    internshipStatus: isIntern ? 'Internship' : 'Regular/Full-Time',
    category: cat,
    inUI: uiJobs.some(u => u.id === j.id),
    inTargetFeed: targetSet.has(j.id),
    reason
  }
})

fs.writeFileSync('scripts/completeDiscrepantAudit.json', JSON.stringify(detailedRecords, null, 2))
console.log(`Saved ${detailedRecords.length} detailed records to scripts/completeDiscrepantAudit.json`)
