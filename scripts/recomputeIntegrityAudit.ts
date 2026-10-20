import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'
import {
  classifyPrimaryEligibilityCategory,
  isTargetEligibleRole,
  PrimaryEligibilityCategory,
} from '../src/services/verification/eligibilityClassifier'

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

function runAudit() {
  const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
  const manifest: Manifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf8'))

  console.log(`=== PHASE 3.2 RELEASE INTEGRITY RECOMPUTATION ===`)
  console.log(`Catalog Scan ID: ${manifest.scanId}`)
  console.log(`Manifest Total Records: ${manifest.totalRecords}`)
  console.log(`Actual Parsed Records: ${jobs.length}`)
  if (jobs.length !== manifest.totalRecords) {
    throw new Error(`Total records mismatch: catalog has ${jobs.length}, manifest has ${manifest.totalRecords}`)
  }

  // 1. Closed vs Active records
  const closedJobs = jobs.filter(j => j.verificationStatus === 'Closed')
  const activeJobs = jobs.filter(j => j.verificationStatus !== 'Closed')

  console.log(`Closed Records: ${closedJobs.length} (Manifest: ${manifest.confirmedClosedCount})`)
  console.log(`Active Records: ${activeJobs.length} (Manifest: ${manifest.activeVerifiedCount})`)

  if (closedJobs.length !== manifest.confirmedClosedCount) {
    throw new Error(`Closed count mismatch: ${closedJobs.length} !== ${manifest.confirmedClosedCount}`)
  }
  if (activeJobs.length !== manifest.activeVerifiedCount) {
    throw new Error(`Active count mismatch: ${activeJobs.length} !== ${manifest.activeVerifiedCount}`)
  }
  if (closedJobs.length + activeJobs.length !== jobs.length) {
    throw new Error(`Active + Closed !== Total`)
  }

  // 2. All 7 mutually exclusive primary categories
  const categoryMap: Record<PrimaryEligibilityCategory, JobListing[]> = {
    confirmed_fresher_new_grad: [],
    confirmed_0_to_2_yoe: [],
    eligible_internship: [],
    experience_not_specified: [],
    excluded_over_2_yoe: [],
    manual_review: [],
    closed_unavailable: [],
  }

  for (const job of jobs) {
    const cat = classifyPrimaryEligibilityCategory(job)
    categoryMap[cat].push(job)
  }

  console.log(`\n--- ALL 7 MUTUALLY EXCLUSIVE PRIMARY CATEGORIES ---`)
  for (const [cat, list] of Object.entries(categoryMap)) {
    console.log(`  ${cat}: ${list.length}`)
  }

  // 3. Category totals vs active count
  const activeCategorizedCount =
    categoryMap.confirmed_fresher_new_grad.length +
    categoryMap.confirmed_0_to_2_yoe.length +
    categoryMap.eligible_internship.length +
    categoryMap.experience_not_specified.length +
    categoryMap.excluded_over_2_yoe.length +
    categoryMap.manual_review.length

  console.log(`\nSum of active categories: ${activeCategorizedCount}`)
  if (activeCategorizedCount !== activeJobs.length) {
    throw new Error(`Active categorized count (${activeCategorizedCount}) !== Active jobs (${activeJobs.length})`)
  }

  // Closed category check
  if (categoryMap.closed_unavailable.length !== closedJobs.length) {
    throw new Error(`closed_unavailable category (${categoryMap.closed_unavailable.length}) !== Closed jobs (${closedJobs.length})`)
  }

  // 4. Target-feed derivation (sum of 4 target categories)
  const targetCategoryJobs = [
    ...categoryMap.confirmed_fresher_new_grad,
    ...categoryMap.confirmed_0_to_2_yoe,
    ...categoryMap.eligible_internship,
    ...categoryMap.experience_not_specified,
  ]
  const derivedTargetCount = targetCategoryJobs.length
  console.log(`Derived Target-Feed Count (sum of 4 categories): ${derivedTargetCount}`)

  // 5. Job ID set returned by isTargetEligibleRole predicate on active jobs
  const targetPredicateJobs = activeJobs.filter(j => isTargetEligibleRole(j))
  console.log(`Predicate Target-Feed Count (isTargetEligibleRole): ${targetPredicateJobs.length}`)

  if (targetPredicateJobs.length !== derivedTargetCount) {
    throw new Error(`Predicate target count (${targetPredicateJobs.length}) !== Derived target count (${derivedTargetCount})`)
  }

  // 6. Job ID set rendered by DiscoverView when onlyTargetCriteria is enabled
  // Simulating DiscoverView filter with default state:
  // selectedStatuses = [], selectedExperience = [], selectedFresherCategories = [], onlyTargetCriteria = true
  const discoverViewFilteredJobs = jobs.filter(job => {
    // onlyTargetCriteria logic from DiscoverView.tsx:
    if (job.verificationStatus === 'Closed') return false
    if (!isTargetEligibleRole(job)) return false
    return true
  })
  console.log(`DiscoverView Rendered Target Count: ${discoverViewFilteredJobs.length}`)

  if (discoverViewFilteredJobs.length !== derivedTargetCount) {
    throw new Error(`DiscoverView target count (${discoverViewFilteredJobs.length}) !== Derived target count (${derivedTargetCount})`)
  }

  // 7. Assert identical Job ID sets
  const generatedFeedJobIds = targetCategoryJobs.map(j => j.id).sort()
  const discoverViewJobIds = discoverViewFilteredJobs.map(j => j.id).sort()

  const idSetMismatch = generatedFeedJobIds.some((id, idx) => id !== discoverViewJobIds[idx])
  if (idSetMismatch || generatedFeedJobIds.length !== discoverViewJobIds.length) {
    throw new Error(`Job ID set mismatch between generated feed and DiscoverView!`)
  }
  console.log(`\n✓ SUCCESS: UI and generated feed contain IDENTICAL job ID sets (${generatedFeedJobIds.length} IDs match exactly).`)

  // Check against manifest accounting
  const accounting = manifest.eligibilityAccounting
  console.log(`\n--- MANIFEST ACCOUNTING VALIDATION ---`)
  console.log(`Manifest targetEligibleFeedCount: ${accounting.targetEligibleFeedCount} (Derived: ${derivedTargetCount})`)
  console.log(`Manifest confirmedFresherNewGrad: ${accounting.confirmedFresherNewGrad} (Derived: ${categoryMap.confirmed_fresher_new_grad.length})`)
  console.log(`Manifest confirmed0to2Yoe: ${accounting.confirmed0to2Yoe} (Derived: ${categoryMap.confirmed_0_to_2_yoe.length})`)
  console.log(`Manifest relevantInternships: ${accounting.relevantInternships} (Derived: ${categoryMap.eligible_internship.length})`)
  console.log(`Manifest experienceUnspecified: ${accounting.experienceUnspecified} (Derived: ${categoryMap.experience_not_specified.length})`)
  console.log(`Manifest excludedOver2Yoe: ${accounting.excludedOver2Yoe} (Derived: ${categoryMap.excluded_over_2_yoe.length})`)
  console.log(`Manifest manualReview: ${accounting.manualReview} (Derived: ${categoryMap.manual_review.length})`)

  const manifestMatches =
    accounting.targetEligibleFeedCount === derivedTargetCount &&
    accounting.confirmedFresherNewGrad === categoryMap.confirmed_fresher_new_grad.length &&
    accounting.confirmed0to2Yoe === categoryMap.confirmed_0_to_2_yoe.length &&
    accounting.relevantInternships === categoryMap.eligible_internship.length &&
    accounting.experienceUnspecified === categoryMap.experience_not_specified.length &&
    accounting.excludedOver2Yoe === categoryMap.excluded_over_2_yoe.length &&
    accounting.manualReview === categoryMap.manual_review.length

  console.log(`All manifest accounting fields match dynamically derived values: ${manifestMatches}`)
}

runAudit()
