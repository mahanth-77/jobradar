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

function reconcile() {
  const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
  const manifest: Manifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf8'))

  console.log(`=== RECONCILING CATALOG SNAPSHOT: ${manifest.scanId} ===`)
  console.log(`Total jobs in catalog: ${jobs.length} (Manifest total: ${manifest.totalRecords})`)
  
  const activeJobs = jobs.filter(j => j.verificationStatus !== 'Closed')
  const closedJobs = jobs.filter(j => j.verificationStatus === 'Closed')
  console.log(`Active jobs: ${activeJobs.length} (Manifest active: ${manifest.activeVerifiedCount})`)
  console.log(`Closed jobs: ${closedJobs.length} (Manifest closed: ${manifest.confirmedClosedCount})`)

  // Worker Category Logic
  const catConfirmedFresher: JobListing[] = []
  const catConfirmed0to2: JobListing[] = []
  const catInternships: JobListing[] = []
  const catUnspecified: JobListing[] = []
  const catExcludedOver2: JobListing[] = []
  const catManualReview: JobListing[] = []

  for (const job of activeJobs) {
    if (job.eligibility?.isAmbiguous || job.experienceLabel === 'Manual review') {
      catManualReview.push(job)
      continue
    }
    const isOver2 =
      job.experienceLevel === 'experienced_3_plus_yoe' ||
      (job.eligibility?.maxExperienceYearsRequired !== undefined && job.eligibility.maxExperienceYearsRequired > 2) ||
      job.fresherCategory === 'not_fresher_eligible'
    if (isOver2) {
      catExcludedOver2.push(job)
      continue
    }
    const isIntern =
      job.employmentType === 'internship' ||
      job.fresherCategory === 'eligible_internship' ||
      /\b(?:intern|internship|co-op)\b/i.test(job.title || '')
    if (isIntern) {
      catInternships.push(job)
      continue
    }
    const isFresher =
      job.fresherCategory === 'confirmed_fresher_new_grad' ||
      job.experienceLabel === 'Confirmed fresher/new-grad' ||
      job.experienceLevel === '2026_graduate' ||
      job.experienceLevel === 'fresher_0_yoe'
    if (isFresher) {
      catConfirmedFresher.push(job)
      continue
    }
    const is0to2 =
      job.fresherCategory === 'confirmed_0_to_2_yoe' ||
      job.experienceLevel === '0_to_1_yoe' ||
      job.experienceLevel === '1_to_2_yoe' ||
      job.experienceLabel === 'Early-career — experience required'
    if (is0to2) {
      catConfirmed0to2.push(job)
      continue
    }
    const isUnspec =
      job.isExperienceUnspecified ||
      job.fresherCategory === 'experience_not_specified' ||
      job.experienceLevel === 'experience_not_specified' ||
      job.experienceLabel === 'Experience not specified'
    if (isUnspec) {
      catUnspecified.push(job)
      continue
    }
    catManualReview.push(job)
  }

  const workerTargetEligible = [
    ...catConfirmedFresher,
    ...catConfirmed0to2,
    ...catInternships,
    ...catUnspecified,
  ]
  const workerTargetSet = new Set(workerTargetEligible.map(j => j.id))

  console.log('\n--- WORKER MUTUALLY EXCLUSIVE BREAKDOWN ---')
  console.log(`Confirmed Fresher / New-Grad: ${catConfirmedFresher.length}`)
  console.log(`Confirmed 0-2 YOE: ${catConfirmed0to2.length}`)
  console.log(`Relevant Internships: ${catInternships.length}`)
  console.log(`Experience Unspecified: ${catUnspecified.length}`)
  console.log(`Worker Target Eligible Sum: ${workerTargetEligible.length}`)
  console.log(`Excluded >2 YOE: ${catExcludedOver2.length}`)
  console.log(`Manual Review: ${catManualReview.length}`)
  console.log(`Active Sum: ${workerTargetEligible.length + catExcludedOver2.length + catManualReview.length}`)

  // 1. Definition 1: The "1,191" Filter (from Phase 2 baseline):
  // Filter where job is active and experienceLevel !== 'experienced_3_plus_yoe' (or in old catalog 895 + 228 + 66 + 2)
  // Let's find every job where experienceLevel !== 'experienced_3_plus_yoe'
  const nonSeniorLevelJobs = activeJobs.filter(j => j.experienceLevel !== 'experienced_3_plus_yoe')
  console.log(`\nActive jobs where experienceLevel !== 'experienced_3_plus_yoe': ${nonSeniorLevelJobs.length}`)

  // 2. Definition 2: Current DiscoverView filter:
  const uiTargetJobs = activeJobs.filter(j => {
    if (j.experienceLevel === 'experienced_3_plus_yoe') return false
    if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) return false
    if (j.fresherCategory === 'not_fresher_eligible') return false
    return true
  })
  console.log(`Current DiscoverView target count: ${uiTargetJobs.length}`)

  // Let's find the difference between nonSeniorLevelJobs and workerTargetEligible:
  const diffNonSeniorVsWorker = nonSeniorLevelJobs.filter(j => !workerTargetSet.has(j.id))
  console.log(`\nRecords in nonSeniorLevelJobs but NOT in workerTargetEligible: ${diffNonSeniorVsWorker.length}`)

  // Let's find the difference between uiTargetJobs and workerTargetEligible:
  const diffUiVsWorker = uiTargetJobs.filter(j => !workerTargetSet.has(j.id))
  console.log(`Records in uiTargetJobs but NOT in workerTargetEligible: ${diffUiVsWorker.length}`)

  // Also check if any job is in workerTargetEligible but not in uiTargetJobs:
  const diffWorkerVsUi = workerTargetEligible.filter(j => !uiTargetJobs.some(u => u.id === j.id))
  console.log(`Records in workerTargetEligible but NOT in uiTargetJobs: ${diffWorkerVsUi.length}`)

  // Let's inspect the exact 50 records if we compare 1,191 vs 1,141!
  // In the Phase 3 report:
  // "Strict-filter result: 1,191 jobs"
  // "Detailed mutually exclusive eligible categories: 54 + 73 + 193 + 821 = 1,141 jobs"
  // "Difference: 50 jobs"
  // Let's see: In the 4,111 catalog, what were the 50 jobs?
  // Let's analyze diffNonSeniorVsWorker:
  console.log('\n--- DETAILED INSPECTION OF DISCREPANT RECORDS ---')
  diffNonSeniorVsWorker.forEach((j, idx) => {
    const inUI = uiTargetJobs.some(u => u.id === j.id)
    const inManual = catManualReview.some(m => m.id === j.id)
    const inOver2 = catExcludedOver2.some(o => o.id === j.id)
    console.log(`[${idx + 1}] ID: ${j.id}`)
    console.log(`    Employer: ${j.employer} | Title: "${j.title}"`)
    console.log(`    Status: ${j.verificationStatus} | ExpLevel: ${j.experienceLevel} | FresherCat: ${j.fresherCategory}`)
    console.log(`    MaxExp: ${j.eligibility?.maxExperienceYearsRequired} | Label: "${j.experienceLabel}"`)
    console.log(`    isInternship: ${j.employmentType === 'internship'} | Ambiguous: ${j.eligibility?.isAmbiguous}`)
    console.log(`    WorkerCategory: ${inManual ? 'manualReview' : inOver2 ? 'excludedOver2Yoe' : 'none'}`)
    console.log(`    IncludedInUIFilter: ${inUI}`)
    console.log(`    Reason: ${
      j.eligibility?.isAmbiguous ? 'Flagged isAmbiguous -> sent to manualReview in worker' :
      j.experienceLabel === 'Manual review' ? 'experienceLabel is Manual review -> sent to manualReview in worker' :
      j.fresherCategory === 'not_fresher_eligible' ? 'fresherCategory is not_fresher_eligible (description required >2 YOE)' :
      (j.eligibility?.maxExperienceYearsRequired && j.eligibility.maxExperienceYearsRequired > 2) ? 'maxExperienceYearsRequired > 2' :
      'Other'
    }\n`)
  })
}

reconcile()
