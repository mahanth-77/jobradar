import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'
import {
  isTargetEligibleRole,
  classifyPrimaryEligibilityCategory,
  isIndiaEligible,
} from '../src/services/verification/eligibilityClassifier'

function inspectQuality() {
  const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
  const active = jobs.filter(j => j.verificationStatus !== 'Closed')
  const target = active.filter(j => isTargetEligibleRole(j))

  console.log(`=== ELIGIBILITY QUALITY AUDIT (Sample Size: ${target.length} target-feed roles) ===`)

  // 1. Check Experience-Unspecified Jobs
  const unspecJobs = target.filter(j => classifyPrimaryEligibilityCategory(j) === 'experience_not_specified')
  console.log(`\n1. Experience-Unspecified Jobs in Target Feed: ${unspecJobs.length}`)

  let mislabelledUnspecAsFresher = 0
  let missingUnspecFlag = 0

  for (const j of unspecJobs) {
    if (j.experienceLabel === 'Confirmed fresher/new-grad' || j.fresherCategory === 'confirmed_fresher_new_grad') {
      mislabelledUnspecAsFresher++
    }
    if (!j.isExperienceUnspecified) {
      missingUnspecFlag++
    }
  }
  console.log(`  Mislabeled as confirmed fresher: ${mislabelledUnspecAsFresher}`)
  console.log(`  Missing isExperienceUnspecified flag: ${missingUnspecFlag}`)

  console.log(`  Sample Experience-Unspecified roles (first 5):`)
  unspecJobs.slice(0, 5).forEach((j, i) => {
    console.log(`  [${i + 1}] ${j.employer} - "${j.title}" | Label: "${j.experienceLabel}" | isUnspec: ${j.isExperienceUnspecified}`)
  })

  // 2. Check Internships
  const internJobs = target.filter(j => classifyPrimaryEligibilityCategory(j) === 'eligible_internship')
  console.log(`\n2. Relevant SWE Internships in Target Feed: ${internJobs.length}`)

  let internshipsWithoutEnrollmentDisclosure = 0
  for (const j of internJobs) {
    if (!j.experienceLabel.includes('Internship')) {
      internshipsWithoutEnrollmentDisclosure++
    }
  }
  console.log(`  Internships without explicit internship label: ${internshipsWithoutEnrollmentDisclosure}`)
  console.log(`  Sample Internship roles (first 5):`)
  internJobs.slice(0, 5).forEach((j, i) => {
    console.log(`  [${i + 1}] ${j.employer} - "${j.title}" | Label: "${j.experienceLabel}" | Type: ${j.employmentType}`)
  })

  // 3. Conflicting Experience Fields Check
  console.log(`\n3. Conflicting or Invalid Fields Check in Target Feed:`)
  const over2InTarget = target.filter(j => (j.eligibility?.maxExperienceYearsRequired ?? 0) > 2)
  const notFresherInTarget = target.filter(j => j.fresherCategory === 'not_fresher_eligible')
  const ambiguousInTarget = target.filter(j => j.eligibility?.isAmbiguous === true || j.experienceLabel === 'Manual review')
  const closedInTarget = target.filter(j => j.verificationStatus === 'Closed')

  console.log(`  Target jobs with maxExperienceYearsRequired > 2: ${over2InTarget.length}`)
  console.log(`  Target jobs with fresherCategory === 'not_fresher_eligible': ${notFresherInTarget.length}`)
  console.log(`  Target jobs with ambiguous/manual_review: ${ambiguousInTarget.length}`)
  console.log(`  Target jobs with Closed status: ${closedInTarget.length}`)

  // 4. Geographic and Destination Quality
  console.log(`\n4. Geographic & Destination Quality:`)
  let unreachableDestinations = 0
  let suspiciousLocations: { employer: string; title: string; location: string }[] = []

  for (const j of target) {
    if (j.destinationType === 'unreachable' || j.applyDestinationType === 'unreachable') {
      unreachableDestinations++
    }
    const isIndia = isIndiaEligible({
      location: j.location,
      remoteEligibility: j.remoteEligibility,
      allowedCountries: j.allowedCountries,
      allowedTimezones: j.allowedTimezones,
    })
    if (!isIndia) {
      suspiciousLocations.push({ employer: j.employer, title: j.title, location: j.location })
    }
  }

  console.log(`  Target jobs with unreachable destination: ${unreachableDestinations}`)
  console.log(`  Target jobs non-India / restricted outside India: ${suspiciousLocations.length}`)
  if (suspiciousLocations.length > 0) {
    console.log(`  Sample non-India matches:`, suspiciousLocations.slice(0, 5))
  }
}

inspectQuality()
