import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'
import { isTargetEligibleRole } from '../src/services/verification/eligibilityClassifier'

export type IndiaEligibilityStatus7 =
  | 'confirmed_india_onsite_hybrid'
  | 'confirmed_india_remote'
  | 'remote_authorization_unclear'
  | 'explicitly_restricted_foreign'
  | 'international_onsite_hybrid'
  | 'global_location_unknown'
  | 'manual_review'

export interface IndiaEligibilityEvaluation7 {
  status: IndiaEligibilityStatus7
  isIndiaEligible: boolean
  label: string
  evidence: string
  uncertaintyNotes?: string
}

const INDIAN_LOCATIONS_REGEX =
  /\b(?:india|bangalore|bengaluru|hyderabad|pune|gurgaon|gurugram|noida|chennai|mumbai|delhi|new\s*delhi|mohali|chandigarh|ahmedabad|kochi|cochin|kolkata|calcutta|thiruvananthapuram|trivandrum|indore|bhubaneswar|nagpur|jaipur|mysore|mysuru|coimbatore|karnataka|maharashtra|telangana|tamil\s*nadu|haryana|uttar\s*pradesh|kerala|west\s*bengal|gujarat|punjab|orissa|odisha|rajasthan|madhya\s*pradesh)\b/i

const EXPLICIT_FOREIGN_RESTRICTION_REGEX =
  /\b(?:us\s*only|usa\s*only|americas?\s*only|emea\s*only|europe\s*only|uk\s*only|north\s*america\s*only|canada\s*only|latam\s*only|united\s*states\s*only|us\s*citizen|green\s*card|(?:security|secret|top\s*secret)\s*clearance|itar|no\s*sponsorship|authorized\s*to\s*work\s*in\s*the\s*us|authorized\s*to\s*work\s*in\s*the\s*uk|authorized\s*to\s*work\s*in\s*canada)\b/i

const NON_SPECIFIC_COUNTRY_TOKENS = new Set([
  'unspecified',
  'unknown',
  'none',
  '',
  'worldwide',
  'all countries',
  'open worldwide',
  'global',
  'anywhere',
])

export function evaluateIndiaEligibility7(job: {
  location?: string
  remoteEligibility?: string
  allowedCountries?: string[]
  allowedTimezones?: string[]
  title?: string
  description?: string
  workArrangement?: string
}): IndiaEligibilityEvaluation7 {
  const loc = (job.location || '').trim()
  const locLower = loc.toLowerCase()
  const titleLower = (job.title || '').toLowerCase()
  const descLower = (job.description || '').toLowerCase()
  const remote = job.remoteEligibility || ''
  const allowed = (job.allowedCountries || [])
    .map(c => c.trim().toLowerCase())
    .filter(c => !NON_SPECIFIC_COUNTRY_TOKENS.has(c))

  const isIndianLocation = INDIAN_LOCATIONS_REGEX.test(locLower)
  const isRemoteArrangement =
    job.workArrangement === 'remote' ||
    /\bremote\b/i.test(locLower) ||
    remote === 'open_worldwide' ||
    remote === 'india_only'

  // 1. Explicit foreign country or work authorization restriction
  const hasTextualForeignRestriction =
    EXPLICIT_FOREIGN_RESTRICTION_REGEX.test(locLower) ||
    EXPLICIT_FOREIGN_RESTRICTION_REGEX.test(titleLower) ||
    EXPLICIT_FOREIGN_RESTRICTION_REGEX.test(descLower)

  const foreignOnlyCountries = allowed.length > 0 && !allowed.includes('india')

  if (
    hasTextualForeignRestriction ||
    foreignOnlyCountries ||
    (remote === 'restricted_regions' && !allowed.includes('india'))
  ) {
    return {
      status: 'explicitly_restricted_foreign',
      isIndiaEligible: false,
      label: 'Foreign restricted (Not India eligible)',
      evidence: hasTextualForeignRestriction
        ? `Explicit foreign country or work authorization restriction in posting text (${loc || 'Text'}).`
        : `Restricted strictly to foreign jurisdiction(s): [${job.allowedCountries?.join(', ')}].`,
      uncertaintyNotes:
        'Candidates residing in India are not legally authorized without foreign residency/citizenship.',
    }
  }

  // 2. Confirmed India on-site or hybrid
  if (isIndianLocation) {
    if (
      isRemoteArrangement &&
      (remote === 'india_only' ||
        /\b(?:india\s*remote|remote[,\s-]+india|anywhere\s*in\s*india)\b/i.test(locLower))
    ) {
      return {
        status: 'confirmed_india_remote',
        isIndiaEligible: true,
        label: 'Confirmed India remote',
        evidence: `Explicitly confirmed India remote opportunity (${loc}).`,
      }
    }
    return {
      status: 'confirmed_india_onsite_hybrid',
      isIndiaEligible: true,
      label: 'Confirmed India on-site/hybrid',
      evidence: `Office/work location verified in India: ${loc}.`,
    }
  }

  // 3. Explicit India remote without Indian city in string
  if (remote === 'india_only' || (allowed.includes('india') && isRemoteArrangement)) {
    return {
      status: 'confirmed_india_remote',
      isIndiaEligible: true,
      label: 'Confirmed India remote',
      evidence: `Designated specifically for remote candidates in India.`,
    }
  }

  // 4. Remote, but country/work-authorization eligibility unclear
  if (isRemoteArrangement || remote === 'open_worldwide') {
    const hasApacOrIst = (job.allowedTimezones || []).some(tz =>
      /\b(?:apac|asia|ist|indian\s*ocean|utc\+5|gmt\+5)\b/i.test(tz)
    )
    if (hasApacOrIst && allowed.includes('india')) {
      return {
        status: 'confirmed_india_remote',
        isIndiaEligible: true,
        label: 'Confirmed India remote (APAC aligned)',
        evidence: `Open worldwide remote with confirmed APAC/IST timezone coverage.`,
      }
    }

    return {
      status: 'remote_authorization_unclear',
      isIndiaEligible: false, // Rule: NEVER infer India eligibility merely because a job says "remote"
      label: 'Remote — India authorization unconfirmed',
      evidence: `Role is listed as remote (${loc || 'Remote'}), but specific Indian work authorization, payroll entity, or APAC timezone alignment is unconfirmed.`,
      uncertaintyNotes:
        'Employer offers remote work, but candidate must verify if cross-border hiring/contracting in India is supported.',
    }
  }

  // 5. Global location eligibility unknown
  if (
    !loc ||
    locLower === 'unspecified' ||
    locLower === 'unknown' ||
    locLower === 'multiple locations' ||
    locLower === 'global'
  ) {
    return {
      status: 'global_location_unknown',
      isIndiaEligible: false,
      label: 'Location unspecified (Unknown)',
      evidence: `Location criteria omitted or unspecified in source listing.`,
      uncertaintyNotes: 'Location was not published by employer; cannot confirm India availability.',
    }
  }

  // 6. Ambiguous location signals requiring manual review
  if (/\b(?:various|multiple|flexible|tbd|see job description)\b/i.test(locLower)) {
    return {
      status: 'manual_review',
      isIndiaEligible: false,
      label: 'Location ambiguous / Manual review',
      evidence: `Ambiguous location descriptor: ${loc}.`,
      uncertaintyNotes: 'Requires manual review of posting details to determine eligible locations.',
    }
  }

  // 7. International on-site/hybrid
  return {
    status: 'international_onsite_hybrid',
    isIndiaEligible: false,
    label: 'International on-site/hybrid',
    evidence: `International on-site or hybrid location: ${loc}.`,
    uncertaintyNotes: 'Requires candidate relocation or local foreign work authorization.',
  }
}

function runAudit() {
  const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
  const active = jobs.filter(j => j.verificationStatus !== 'Closed')
  const target = active.filter(j => isTargetEligibleRole(j))

  console.log(`=== AUDITING 7-WAY INDIA ELIGIBILITY ON TARGET FEED (${target.length} jobs) ===`)

  const counts: Record<IndiaEligibilityStatus7, JobListing[]> = {
    confirmed_india_onsite_hybrid: [],
    confirmed_india_remote: [],
    remote_authorization_unclear: [],
    explicitly_restricted_foreign: [],
    international_onsite_hybrid: [],
    global_location_unknown: [],
    manual_review: []
  }

  for (const j of target) {
    const res = evaluateIndiaEligibility7(j)
    counts[res.status].push(j)
  }

  console.log('\n--- 7-WAY MUTUALLY EXCLUSIVE BREAKDOWN ---')
  for (const [status, list] of Object.entries(counts)) {
    console.log(`  ${status}: ${list.length}`)
  }

  const confirmedIndiaCount = counts.confirmed_india_onsite_hybrid.length + counts.confirmed_india_remote.length
  console.log(`\nConfirmed India Eligible Total: ${confirmedIndiaCount}`)
  console.log(`Non-India / Unconfirmed / Foreign Total: ${target.length - confirmedIndiaCount}`)
  console.log(`Total Target: ${target.length}`)
}

runAudit()
