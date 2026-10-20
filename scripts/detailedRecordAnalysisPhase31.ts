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

function runAnalysis() {
  const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
  const manifest: Manifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf8'))

  const active = jobs.filter(j => j.verificationStatus !== 'Closed')

  // The 1,191 loose non-senior filter (from Phase 2 baseline):
  // Jobs where experienceLevel !== 'experienced_3_plus_yoe'
  const nonSeniorJobs = active.filter(j => j.experienceLevel !== 'experienced_3_plus_yoe')

  // Mutually exclusive categories logic from worker:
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

  const categoryTargetList = active.filter(j => {
    const cat = getCategory(j)
    return (
      cat === 'confirmed_fresher_new_grad' ||
      cat === 'confirmed_0_to_2_yoe' ||
      cat === 'eligible_internship' ||
      cat === 'experience_not_specified'
    )
  })

  const categoryTargetSet = new Set(categoryTargetList.map(j => j.id))

  // Find all records that are in nonSeniorJobs but NOT in categoryTargetList:
  const discrepantRecords = nonSeniorJobs.filter(j => !categoryTargetSet.has(j.id))

  console.log(`Snapshot Scan ID: ${manifest.scanId}`)
  console.log(`Active non-senior jobs (loose): ${nonSeniorJobs.length}`)
  console.log(`Detailed mutually exclusive target jobs: ${categoryTargetList.length}`)
  console.log(`Discrepant records count: ${discrepantRecords.length}`)

  // Also check DiscoverView UI filter discrepancy
  const uiTargetJobs = active.filter(j => {
    if (j.experienceLevel === 'experienced_3_plus_yoe') return false
    if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) return false
    if (j.fresherCategory === 'not_fresher_eligible') return false
    return true
  })
  const uiDiscrepantRecords = uiTargetJobs.filter(j => !categoryTargetSet.has(j.id))
  console.log(`UI target jobs: ${uiTargetJobs.length}`)
  console.log(`UI discrepant records (in UI but not in categoryTarget): ${uiDiscrepantRecords.length}`)

  // Output detailed record inspection in JSON so we can analyze and report every field
  const recordAuditOutput = discrepantRecords.map((j, index) => {
    const isIntern =
      j.employmentType === 'internship' ||
      j.fresherCategory === 'eligible_internship' ||
      /\b(?:intern|internship|co-op)\b/i.test(j.title || '')
    const cat = getCategory(j)
    const inUI = uiTargetJobs.some(u => u.id === j.id)

    let reason = ''
    if (j.eligibility?.isAmbiguous) {
      reason = 'Flagged isAmbiguous: contradictory title vs requirements, requires manual review'
    } else if (j.experienceLabel === 'Manual review') {
      reason = 'experienceLabel is Manual review: unconfirmed qualifications, excluded from automated feed'
    } else if (j.fresherCategory === 'not_fresher_eligible') {
      reason = 'fresherCategory is not_fresher_eligible: job description text requires >2 years of experience'
    } else if (j.eligibility?.maxExperienceYearsRequired && j.eligibility.maxExperienceYearsRequired > 2) {
      reason = `maxExperienceYearsRequired is ${j.eligibility.maxExperienceYearsRequired} (>2 YOE threshold)`
    } else {
      reason = 'Excluded from target feed by strict classifier'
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
      actualWorkerCategory: cat,
      includedInLooseFilter: true,
      includedInCurrentUIFilter: inUI,
      reason,
    }
  })

  fs.writeFileSync(
    'scripts/discrepantRecordsAudit.json',
    JSON.stringify(recordAuditOutput, null, 2),
    'utf8'
  )
  console.log(`\nSaved ${recordAuditOutput.length} audited records to scripts/discrepantRecordsAudit.json`)
}

runAnalysis()
