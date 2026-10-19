import fs from 'fs'
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry'
import type { JobListing } from '../src/types/job'

interface StatsSummary {
  totalConfiguredSources: number
  uniqueEmployers: number
  openJobsCount: number
  closedJobsCount: number
  totalJobsInFeed: number
  strictFresherOpenJobs: number
  internshipsOpenCount: number
  unspecifiedExpOpenJobs: number
  indiaLocatedOpenJobs: number
  indiaRemoteOpenJobs: number
  worldwideRemoteOpenJobs: number
  totalIndiaEligibleOpenJobs: number
  javaBackendOpenCandidateJobs: number
  javaAnyOpenCandidateJobs: number
  sourceStatusBreakdown: Record<string, number>
}

const rawCatalog = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8')) as JobListing[]

const openJobs = rawCatalog.filter(j => j.verificationStatus === 'Verified' || j.verificationStatus === 'Needs recheck')
const closedJobs = rawCatalog.filter(j => j.verificationStatus === 'Closed')

// Strict experience eligibility:
// 2026 batch / new grad / fresher (0-2 YOE)
// Excludes > 2 YOE, excludes experienced_3_plus_yoe, excludes unspecified experience
const strictFresherOpenJobs = openJobs.filter(j => {
  if (j.isExperienceUnspecified) return false
  if (j.experienceLevel === 'experienced_3_plus_yoe') return false
  if (j.eligibility.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) return false
  return (
    j.experienceLevel === '2026_graduate' ||
    j.experienceLevel === 'fresher_0_yoe' ||
    j.experienceLevel === '0_to_1_yoe' ||
    j.experienceLevel === '1_to_2_yoe' ||
    j.eligibility.accepts2026Grads ||
    j.eligibility.acceptsFreshers
  )
})

// Internships (open)
const internshipsOpen = openJobs.filter(j => 
  j.employmentType === 'internship' || 
  j.category === 'internship_graduate_program' ||
  j.title.toLowerCase().includes('intern')
)

// Unspecified experience (open)
const unspecifiedExpOpen = openJobs.filter(j => j.isExperienceUnspecified || j.experienceLevel === 'experience_not_specified')

// Geographic classification for open jobs:
const indiaLocated = openJobs.filter(j => 
  (j.location.toLowerCase().includes('india') || 
   j.allowedCountries.includes('India')) && 
  (j.workArrangement === 'on_site' || j.workArrangement === 'hybrid')
)

const indiaRemote = openJobs.filter(j => 
  j.remoteEligibility === 'india_only' || 
  (j.workArrangement === 'remote' && j.location.toLowerCase().includes('india') && j.remoteEligibility !== 'open_worldwide')
)

const worldwideRemote = openJobs.filter(j => 
  j.remoteEligibility === 'open_worldwide' || 
  j.allowedCountries.includes('Worldwide')
)

// Java / Backend opportunities meeting candidate criteria (strict fresher/2026 + India eligible)
const candidateEligibleOpen = openJobs.filter(j => {
  // Experience filter:
  const isExpEligible = 
    !j.isExperienceUnspecified &&
    j.experienceLevel !== 'experienced_3_plus_yoe' &&
    (j.eligibility.maxExperienceYearsRequired === undefined || j.eligibility.maxExperienceYearsRequired <= 2) &&
    (j.experienceLevel === '2026_graduate' ||
     j.experienceLevel === 'fresher_0_yoe' ||
     j.experienceLevel === '0_to_1_yoe' ||
     j.experienceLevel === '1_to_2_yoe' ||
     j.eligibility.accepts2026Grads ||
     j.eligibility.acceptsFreshers)

  // Geo filter:
  const isGeoEligible =
    j.allowedCountries.includes('India') ||
    j.remoteEligibility === 'open_worldwide' ||
    j.remoteEligibility === 'india_only'

  return isExpEligible && isGeoEligible
})

const javaBackendOpen = candidateEligibleOpen.filter(j => 
  j.category === 'java_backend' ||
  j.category === 'backend_developer' ||
  j.tags.includes('Java / Spring') ||
  /(?:java|spring\s*boot)/i.test(`${j.title} ${j.description}`)
)

// Unique canonical employers in registry
const canonicalEmployers = new Set(EMPLOYER_SOURCE_REGISTRY.map(s => s.companyName.trim()))

const stats: StatsSummary = {
  totalConfiguredSources: EMPLOYER_SOURCE_REGISTRY.length,
  uniqueEmployers: canonicalEmployers.size,
  openJobsCount: openJobs.length,
  closedJobsCount: closedJobs.length,
  totalJobsInFeed: rawCatalog.length,
  strictFresherOpenJobs: strictFresherOpenJobs.length,
  internshipsOpenCount: internshipsOpen.length,
  unspecifiedExpOpenJobs: unspecifiedExpOpen.length,
  indiaLocatedOpenJobs: indiaLocated.length,
  indiaRemoteOpenJobs: indiaRemote.length,
  worldwideRemoteOpenJobs: worldwideRemote.length,
  totalIndiaEligibleOpenJobs: openJobs.filter(j => j.allowedCountries.includes('India') || j.remoteEligibility === 'open_worldwide' || j.remoteEligibility === 'india_only').length,
  javaBackendOpenCandidateJobs: javaBackendOpen.length,
  javaAnyOpenCandidateJobs: openJobs.filter(j => /(?:java|spring\s*boot)/i.test(`${j.title} ${j.description}`)).length,
  sourceStatusBreakdown: {
    greenhouse: EMPLOYER_SOURCE_REGISTRY.filter(s => s.platform === 'greenhouse').length,
    lever: EMPLOYER_SOURCE_REGISTRY.filter(s => s.platform === 'lever').length,
    ashby: EMPLOYER_SOURCE_REGISTRY.filter(s => s.platform === 'ashby').length,
  }
}

console.log(JSON.stringify(stats, null, 2))
