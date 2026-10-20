import * as fs from 'node:fs'
import { execSync } from 'node:child_process'
import type { JobListing } from '../src/types/job'

const p2Json = execSync('git show 281523e:public/data/latest-jobs.json', { maxBuffer: 100 * 1024 * 1024 }).toString('utf8')
const jobsP2: JobListing[] = JSON.parse(p2Json)
const activeP2 = jobsP2.filter(j => j.verificationStatus !== 'Closed')

// Section 1 derivation of 1,191:
// 895 experience_not_specified + 228 2026_graduate + 66 0_to_1_yoe (<=2) + 2 1_to_2_yoe (<=2) = 1,191
const set1191 = activeP2.filter(j => {
  if (j.experienceLevel === 'experience_not_specified') return true
  if (j.experienceLevel === '2026_graduate') return true
  if (j.experienceLevel === '0_to_1_yoe' && (j.eligibility?.maxExperienceYearsRequired ?? 0) <= 2) return true
  if (j.experienceLevel === '1_to_2_yoe' && (j.eligibility?.maxExperienceYearsRequired ?? 0) <= 2) return true
  return false
})
console.log('Set 1191 count from Phase 2 snapshot:', set1191.length)

// Phase 3 catalog
const jobsP3: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const activeP3 = jobsP3.filter(j => j.verificationStatus !== 'Closed')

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

const targetP3 = activeP3.filter(j => {
  const cat = classifyJob(j)
  return ['confirmed_fresher_new_grad', 'confirmed_0_to_2_yoe', 'eligible_internship', 'experience_not_specified'].includes(cat)
})
console.log('Set 1141 count from Phase 3 snapshot:', targetP3.length)

const targetP3Set = new Set(targetP3.map(j => j.id))

// Records in set1191 but NOT in targetP3:
const discrepant1191 = set1191.filter(j => !targetP3Set.has(j.id))
console.log('Records in 1,191 but NOT in 1,141:', discrepant1191.length)

// Also records in targetP3 but NOT in set1191:
const addedIn1141 = targetP3.filter(j => !set1191.some(s => s.id === j.id))
console.log('Records in 1,141 but NOT in 1,191:', addedIn1141.length)

// Net difference:
console.log('Net difference:', discrepant1191.length - addedIn1141.length)

// Save the record-level analysis:
const discrepantOutput = discrepant1191.map((j, idx) => {
  const p3Match = jobsP3.find(p => p.id === j.id)
  const isIntern =
    j.employmentType === 'internship' ||
    j.fresherCategory === 'eligible_internship' ||
    /\b(?:intern|internship|co-op)\b/i.test(j.title || '')
  
  let reason = ''
  if (!p3Match) {
    reason = 'Record was removed/delisted in Phase 3 scan'
  } else if (p3Match.verificationStatus === 'Closed') {
    reason = 'Requisition was confirmed closed/delisted in Phase 3 scan'
  } else {
    const p3Cat = classifyJob(p3Match)
    if (p3Cat === 'manual_review') {
      reason = 'Classified as manual_review in Phase 3 due to ambiguous/unconfirmed qualifications (was loosely counted in 1,191)'
    } else if (p3Cat === 'excluded_over_2_yoe') {
      reason = `Classified as excluded_over_2_yoe in Phase 3 (fresherCategory=${p3Match.fresherCategory}, maxExp=${p3Match.eligibility?.maxExperienceYearsRequired})`
    } else {
      reason = `Phase 3 category: ${p3Cat}`
    }
  }

  return {
    index: idx + 1,
    jobId: j.id,
    employer: j.employer,
    title: j.title,
    verificationStatus: j.verificationStatus,
    experienceLevel: j.experienceLevel,
    fresherCategory: j.fresherCategory || 'unspecified',
    maxRequiredExperience: j.eligibility?.maxExperienceYearsRequired ?? 'unspecified',
    internshipStatus: isIntern ? 'Internship' : 'Regular/Full-Time',
    phase3Status: p3Match ? p3Match.verificationStatus : 'Gone',
    phase3Category: p3Match ? classifyJob(p3Match) : 'Gone',
    reason
  }
})

fs.writeFileSync('scripts/discrepancy_1191_vs_1141.json', JSON.stringify(discrepantOutput, null, 2))
console.log(`Saved ${discrepantOutput.length} records to scripts/discrepancy_1191_vs_1141.json`)
