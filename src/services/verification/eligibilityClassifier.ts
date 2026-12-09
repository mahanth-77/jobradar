import type { ExperienceLevel, FresherCategory } from '../../types/job'
import type { JobListing } from '../../types/job'

export interface CandidateEligibilityEvaluation {
  level: ExperienceLevel
  label: string
  fresherCategory: FresherCategory
  isUnspecified: boolean
  isAmbiguous: boolean
  summary: string
  sourceQuote: string
  accepts2026: boolean
  acceptsFreshers: boolean
  maxExperienceYears?: number
}

export type StrictEligibilityLabel =
  | 'Confirmed fresher/new-grad'
  | 'Early-career — experience required'
  | 'Internship — enrollment required'
  | 'Experience not specified'
  | 'Closed/unavailable'
  | 'Manual review'

export type IndiaEligibilityStatus =
  | 'confirmed_india_onsite_hybrid'
  | 'confirmed_india_remote'
  | 'remote_authorization_unclear'
  | 'explicitly_restricted_foreign'
  | 'international_onsite_hybrid'
  | 'global_location_unknown'
  | 'manual_review'

export interface IndiaEligibilityEvaluation {
  status: IndiaEligibilityStatus
  isIndiaEligible: boolean
  label: string
  evidence: string
  uncertaintyNotes?: string
}

export const EXPLICIT_2026_BATCH_REGEX =
  /(?:\bclass\s*of\s*2026\b|\bbatch\s*(?:of\s*)?2026\b|\b2026\s*batch\b|\b2026\s*batch\s*eligible\b|\bgraduating\s*(?:in\s*|by\s*|between\s*[^.,;\n]*?and\s*)?2026\b|\bcompleting\s*(?:degrees?|studies)?\s*(?:in\s*)?2026\b|\bgraduation\s*(?:year|date)?\s*[:–—]?\s*(?:in\s*)?2026\b|\b2026\s*(?:pass\s*out|passing\s*out)\b|\b(?:december\s*2025\s*(?:or|to|[-–—])\s*(?:may|june|july|august|december)?\s*2026)\s*graduat|\b(?:2025\s*(?:and|[-–—/]|or)\s*2026|2026\s*(?:and|[-–—/]|or)\s*2025)\s*(?:new\s*)?grad(?:uate)?s?|\b2026\s*(?:new\s*)?grad(?:uate)?s?|\b(?:new\s*grad(?:uate)?|campus\s*hire)\s*\([^)]*2026[^)]*\)|\b(?:summer|fall|winter|spring)\s*2026\s*intern(?:ship)?|\b2026\s*(?:summer|fall|winter|spring)\s*intern(?:ship)?|\b2026\s*intern(?:ship)?|\bintern(?:ship)?\s*[-–—:]?\s*2026|\bintern[a-z]*\s*[-–—:]?\s*[^.,;\n]{0,20}\b2026\b|\b2026\b[^.,;\n]{0,20}\bintern[a-z]*\b|\bdec(?:ember)?\s*2026\b)/i

export const FALSE_POSITIVE_2026_PATTERNS = [
  /\b(?:fiscal|fy|q[1-4]|financial\s*year)\s*(?:2026|26)\b/i,
  /\bclosing\s*fiscal\s*2026\b/i,
  /\brevenue\s*(?:in|for)?\s*2026\b/i,
  /\b(?:will\s*close|closing\s*date|window\s*(?:will\s*)?close|applications?\s*close)\s*(?:on|by)?\s*[^.,;\n]{0,30}\b2026\b/i,
  /\b(?:start|join|apply)\s*(?:before|by|on)?\s*[^.,;\n]{0,30}\b2026\b/i,
  /\bposted\s*(?:on|in)?\s*[^.,;\n]{0,20}\b2026\b/i,
  /\bdeadline\s*[:–—]?\s*[^.,;\n]{0,30}\b2026\b/i,
  /\bin\s*2026,\s*we\s*launched\b/i,
  /\bby\s*2026,\s*we\s*(?:aim|plan|expect|target)\b/i,
  /\b2026\s+egm\b/i,
  /\b2026\s*(?:ms|vm)\b/i,
  /(?:©|copyright|\(c\))\s*2026\b/i,
]

export const OTHER_BATCH_RESTRICTION_REGEX =
  /\b(?:class\s*of\s*2027|batch\s*(?:of\s*)?2027|2027\s*batch|graduating\s*(?:in\s*)?2027|2027\s*grad(?:uate)?|2027\s*intern|intern(?:ship)?\s*[-–—:]?\s*2027|summer\s*2027|2027\s*only|class\s*of\s*2024|batch\s*(?:of\s*)?2024|2024\s*batch|graduating\s*(?:in\s*)?2024|2024\s*grad(?:uate)?)\b/i

export function hasExplicit2026CohortEvidence(text: string): boolean {
  if (!text) return false

  // Negative 2026 phrasing (e.g. "not accepting 2026 graduates")
  const hasNegative2026Context =
    /\b(?:not\s*(?:open\s*to|accepting|eligible)\s*(?:for\s*)?2026|not\s*2026|excluding\s*2026|no\s*2026\s*grads?)\b/i.test(
      text
    )
  if (hasNegative2026Context) return false

  const hasOtherBatch = OTHER_BATCH_RESTRICTION_REGEX.test(text)
  const match = text.match(EXPLICIT_2026_BATCH_REGEX)
  if (!match) return false

  const idx = match.index || 0
  const snippet = text.slice(Math.max(0, idx - 40), Math.min(text.length, idx + 80)).replace(/\s+/g, ' ')
  for (const fp of FALSE_POSITIVE_2026_PATTERNS) {
    if (fp.test(snippet)) return false
  }

  if (/\b(?:not\s*(?:open\s*to|accepting|eligible)\s*(?:for\s*)?2026|not\s*2026|excluding\s*2026|no\s*2026\s*grads?)\b/i.test(snippet)) {
    return false
  }

  // If other batch is restricted (e.g. 2027 only), only accept if 2026 is explicitly jointly included (e.g. 2025 and 2026)
  if (hasOtherBatch && !/\b(?:2026\s*(?:and|or)\s*2027|2027\s*(?:and|or)\s*2026|2025\s*(?:and|or)\s*2026|2026\s*(?:and|or)\s*2025)\b/i.test(text)) {
    return false
  }

  return true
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

/**
 * Fully evaluates India eligibility into 6 mutually exclusive categories:
 * 1. confirmed_india_onsite_hybrid
 * 2. confirmed_india_remote
 * 3. remote_authorization_unclear
 * 4. explicitly_restricted_foreign
 * 5. global_location_unknown
 * 6. other_locations_manual_review
 *
 * Enforces rule: Never infer India eligibility merely because a job says "remote".
 * Treat country-specific remote restrictions and work authorization as first-class signals.
 * Do not classify an unknown location as India-eligible.
 */
export function evaluateIndiaEligibility(job: {
  location?: string
  remoteEligibility?: string
  allowedCountries?: string[]
  allowedTimezones?: string[]
  title?: string
  description?: string
  workArrangement?: string
}): IndiaEligibilityEvaluation {
  const loc = (job.location || '').trim()
  const locLower = loc.toLowerCase()
  const titleLower = (job.title || '').toLowerCase()
  const descLower = (job.description || '').toLowerCase()
  const remote = job.remoteEligibility || ''
  const allowed = (job.allowedCountries || [])
    .map(c => c.trim().toLowerCase())
    .filter(c => !NON_SPECIFIC_COUNTRY_TOKENS.has(c))

  const isIndianLocation = INDIAN_LOCATIONS_REGEX.test(locLower)
  const hasIndiaRemoteLocation = /\b(?:india\s*[(-]?\s*remote|remote[,\s-]+india|anywhere\s*in\s*india)\b/i.test(locLower)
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

  // Directory records preserve missing arrangements explicitly. A location
  // alone cannot establish whether the job is on-site or remote.
  if (job.workArrangement === 'unspecified' && !isRemoteArrangement) {
    return {
      status: 'manual_review',
      isIndiaEligible: false,
      label: 'Work arrangement unspecified',
      evidence: loc && locLower !== 'unspecified' ? `Posted location: ${loc}.` : 'Location and work arrangement were not confirmed.',
    }
  }

  if (job.workArrangement === 'remote' && remote === 'unspecified' &&
      !hasIndiaRemoteLocation) {
    return {
      status: 'remote_authorization_unclear',
      isIndiaEligible: false,
      label: 'Remote — India authorization unconfirmed',
      evidence: 'The posting identifies a remote arrangement without a confirmed hiring scope.',
    }
  }

  // 2. Confirmed India on-site or hybrid
  if (isIndianLocation) {
    if (
      isRemoteArrangement &&
      (remote === 'india_only' ||
        hasIndiaRemoteLocation)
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
    // If it's a global remote role, check if allowedTimezones explicitly confirms APAC/IST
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

/**
 * Checks whether an opportunity is genuinely open to candidates residing in India.
 * Enforces strict verification against the 6-way India eligibility evaluation.
 */
export function isIndiaEligible(job: {
  location?: string
  remoteEligibility?: string
  allowedCountries?: string[]
  allowedTimezones?: string[]
  title?: string
  description?: string
  workArrangement?: string
}): boolean {
  return evaluateIndiaEligibility(job).isIndiaEligible
}

/**
 * Internship evidence must override conflicting fresher metadata, but the broad
 * internship_graduate_program category is not sufficient: it also contains
 * full-time university graduate roles.
 */
function hasInternshipEvidence(job: Partial<JobListing>): boolean {
  return (
    job.employmentType === 'internship' ||
    job.fresherCategory === 'eligible_internship' ||
    job.experienceLabel === 'Internship — enrollment required' ||
    /\b(?:intern|internship|co-op)\b/i.test(job.title || '')
  )
}

/**
 * Returns the exact, user-mandated strict eligibility label for any job listing.
 */
export function getStrictEligibilityLabel(job: Partial<JobListing>): StrictEligibilityLabel {
  // 1. Closed or unreachable
  if (
    job.verificationStatus === 'Closed' ||
    job.destinationType === 'unreachable' ||
    job.applyDestinationType === 'unreachable'
  ) {
    return 'Closed/unavailable'
  }

  // 2. Internship (requires enrollment)
  if (hasInternshipEvidence(job)) {
    return 'Internship — enrollment required'
  }

  // 3. Ambiguous requirements or manual review
  if (job.eligibility?.isAmbiguous || job.experienceLabel === 'Manual review') {
    return 'Manual review'
  }

  // 4. Experience not specified
  if (
    job.isExperienceUnspecified ||
    job.fresherCategory === 'experience_not_specified' ||
    job.experienceLevel === 'experience_not_specified'
  ) {
    return 'Experience not specified'
  }

  // 5. Confirmed fresher / new grad (0 YOE, GET, 2026 Batch)
  if (
    job.fresherCategory === 'confirmed_fresher_new_grad' ||
    job.experienceLabel === 'Confirmed fresher/new-grad'
  ) {
    if (
      job.eligibility?.maxExperienceYearsRequired !== undefined &&
      job.eligibility.maxExperienceYearsRequired > 0 &&
      !job.eligibility.acceptsFreshers
    ) {
      return 'Early-career — experience required'
    }
    return 'Confirmed fresher/new-grad'
  }

  // 6. Early-career — experience required (1+ YOE, 1-2 YOE, 1-3 YOE, junior with required experience, etc.)
  if (
    job.fresherCategory === 'confirmed_0_to_2_yoe' ||
    job.experienceLabel === 'Early-career — experience required' ||
    job.experienceLevel === '0_to_1_yoe' ||
    job.experienceLevel === '1_to_2_yoe' ||
    job.fresherCategory === 'not_fresher_eligible' ||
    job.experienceLevel === 'experienced_3_plus_yoe'
  ) {
    return 'Early-career — experience required'
  }

  return 'Manual review'
}

/**
 * Production-grade Candidate Eligibility Classifier.
 * 
 * Reconciles structured fields, job titles, and job description texts.
 * Correctly handles contradictory cases:
 * 1. "New graduate" in title but 3+ years required in description -> Strictly Senior/Mid (Excluded from entry-level)
 * 2. "Software Engineer" with senior-level requirements -> Excluded from entry-level
 * 3. An internship requiring current student enrollment -> Kept as Internship (Student)
 * 4. A role accepting only 2027 graduates -> Ineligible for 2026 graduating batch
 * 5. A role with no stated experience requirement -> Strictly "Experience not specified"
 * 
 * Maps every opportunity to exactly one of 5 mutually exclusive, honest categories:
 * 1. 'confirmed_fresher_new_grad' - Confirmed fresher / new graduate (explicit 2026 batch, new grad, 0 YOE, GET)
 * 2. 'confirmed_0_to_2_yoe' - Confirmed 0-2 years' experience (explicit 0-1, 1-2, 0-2 YOE, SDE I, Associate Engineer)
 * 3. 'eligible_internship' - Eligible software engineering internships
 * 4. 'experience_not_specified' - Experience not specified (or ambiguous wide range >= 3 years) - needs review
 * 5. 'not_fresher_eligible' - Senior, staff, lead, principal, architect, manager, or >= 3 YOE required
 */
export function evaluateCandidateEligibility(
  title: string,
  plainTextContent: string
): CandidateEligibilityEvaluation {
  const t = title.trim()
  const tLower = t.toLowerCase()
  const content = plainTextContent.toLowerCase()

  // 1. EXTRACT NUMERIC YEARS OF EXPERIENCE (YOE) FROM CONTENT FIRST
  // Match patterns like:
  // "3+ years of professional backend software development experience", "5+ years designing distributed systems", "minimum 3 years", "0-2 years", etc.
  const numericYoeMatch = plainTextContent.match(
    /(?:(?:minimum|at\s*least|requires?)\s+)?(\d+)(?:\s*(?:to|[-–—])\s*(\d+))?\s*\+?\s*years?(?:\s+of)?(?:\s+[^.,\n]{0,80}?(?:experience|designing|building|working|development|engineering|industry))?/i
  )

  let statedMinYears: number | undefined
  let statedMaxYears: number | undefined
  let yoeQuote = ''

  if (numericYoeMatch) {
    statedMinYears = parseInt(numericYoeMatch[1], 10)
    statedMaxYears = numericYoeMatch[2] ? parseInt(numericYoeMatch[2], 10) : statedMinYears
    const quoteIndex = numericYoeMatch.index || 0
    yoeQuote = plainTextContent.slice(Math.max(0, quoteIndex - 25), quoteIndex + 95).replace(/\s+/g, ' ').trim()
  }

  // 1b. Check for negative new grad phrasing ("new grad — do not apply", "not open to new grads", etc.)
  const hasNegativeNewGradContext =
    /\b(?:do\s*not\s*apply|please\s*do\s*not\s*apply|not\s*open\s*to\s*(?:new\s*grads?|interns?)|not\s*accepting\s*(?:new\s*grads?|interns?)|new\s*grads?\s*[-–—:]?\s*(?:do\s*not|please\s*do\s*not)\s*apply)\b/i.test(
      content
    ) ||
    /\bnew\s*grads?\s*[-–—:]?\s*(?:do\s*not|please\s*do\s*not)\s*apply\b/i.test(tLower)

  // 2. CONTRADICTION CHECK: Title mentions "New Grad" or "Junior", but description requires >= 3 YOE
  // (Internships are student programs and never require 3+ YOE)
  const isInternship = /\b(?:intern|internship|co-op|industrial\s+trainee)\b/i.test(tLower) || /\binternship program\b/i.test(content)
  if (!isInternship && statedMinYears !== undefined && statedMinYears >= 3) {
    const hasMisleadingEntryTitle = /\b(?:new\s*grad|graduate|junior|entry[\s-]level|associate|sde[- ]?[i1]|software\s+engineer\s+[i1])\b/i.test(tLower)
    return {
      level: 'experienced_3_plus_yoe',
      label: 'Early-career — experience required',
      fresherCategory: 'not_fresher_eligible',
      isUnspecified: false,
      isAmbiguous: hasMisleadingEntryTitle,
      summary: hasMisleadingEntryTitle
        ? `Title indicates entry-level/graduate, but description explicitly requires ${statedMinYears}+ years of experience. Excluded from strict fresher eligibility.`
        : `Requires ${statedMinYears}+ years of experience. Excluded from entry-level candidates.`,
      sourceQuote: yoeQuote || `Requires ${statedMinYears}+ years experience.`,
      accepts2026: false,
      acceptsFreshers: false,
      maxExperienceYears: statedMinYears,
    }
  }

  // 2b. NEGATIVE PHRASING CHECK: Explicit "new grad — do not apply"
  if (hasNegativeNewGradContext && !isInternship) {
    const isJuniorOrEarly = statedMinYears !== undefined && statedMinYears <= 3
    return {
      level: statedMinYears !== undefined && statedMinYears >= 3 ? 'experienced_3_plus_yoe' : '0_to_1_yoe',
      label: isJuniorOrEarly ? 'Early-career — experience required' : 'Manual review',
      fresherCategory: 'not_fresher_eligible',
      isUnspecified: statedMinYears === undefined,
      isAmbiguous: false,
      summary: 'Posting explicitly states "new grad — do not apply". Freshers and new graduates are ineligible.',
      sourceQuote: 'Posting explicitly specifies new graduates should not apply.',
      accepts2026: false,
      acceptsFreshers: false,
      maxExperienceYears: statedMinYears,
    }
  }

  // 3. SENIORITY IN TITLE CHECK (Senior, Staff, Principal, Distinguished, Lead, Architect, Director, Manager)
  const isSeniorTitle =
    /\b(?:senior|sr\.?|staff|principal|distinguished|fellow|chief|lead|director|head of|vp|vice\s+president|architect|manager)\b/i.test(tLower) &&
    !/\b(?:intern|internship|co-op)\b/i.test(tLower)
  if (isSeniorTitle) {
    return {
      level: 'experienced_3_plus_yoe',
      label: 'Excluded >2 YOE',
      fresherCategory: 'not_fresher_eligible',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Senior or leadership technical role. Does not accept freshers.',
      sourceQuote: `Title explicitly designates seniority: "${t}".`,
      accepts2026: false,
      acceptsFreshers: false,
      maxExperienceYears: 5,
    }
  }

  // 3b. MID / SENIOR LEVEL NUMBERING CHECK (SDE II, SWE 2, Level 2+, Software Engineer II, etc.)
  const isMidOrSeniorLevel =
    /\b(?:sde|swe|sdet|software\s+(?:development\s+)?engineer|developer|systems?\s+engineer|test\s+engineer|qa\s+engineer|engineer)\s*[-–—]?\s*(?:ii|iii|iv|v|2|3|4|5)\b/i.test(tLower) ||
    /\b(?:sde|swe|sdet)\s*[-–—]\s*(?:ii|iii|iv|v|2|3|4|5)\b/i.test(tLower) ||
    /\b(?:level|lvl|l)[-\s]*(?:2|3|4|5|6)\b/i.test(tLower) ||
    /\bsoftware\s+development\s+engineer\s+in\s+test\s*[-–—]?\s*(?:ii|iii|iv|v|2|3|4|5)\b/i.test(tLower)
  if (isMidOrSeniorLevel && !isInternship) {
    return {
      level: 'experienced_3_plus_yoe',
      label: 'Excluded >2 YOE',
      fresherCategory: 'not_fresher_eligible',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Mid or senior level technical role (Level II+ / SDE II+). Requires 2+ years of professional experience.',
      sourceQuote: `Title explicitly designates mid/senior level: "${t}".`,
      accepts2026: false,
      acceptsFreshers: false,
      maxExperienceYears: 3,
    }
  }

  // 4. BATCH SPECIFICITY & GRADUATION CHECKS
  // Explicit 2027 Only Restriction Check
  const has2027Restriction = OTHER_BATCH_RESTRICTION_REGEX.test(tLower) || OTHER_BATCH_RESTRICTION_REGEX.test(content)
  const hasExplicit2026 = hasExplicit2026CohortEvidence(`${t} ${content}`)

  if (has2027Restriction && !hasExplicit2026) {
    const grad2027Match = plainTextContent.match(OTHER_BATCH_RESTRICTION_REGEX)
    const qIndex = grad2027Match ? grad2027Match.index || 0 : 0
    const quote = plainTextContent.slice(Math.max(0, qIndex - 25), qIndex + 120).replace(/\s+/g, ' ').trim()
    return {
      level: 'experience_not_specified',
      label: 'Manual review',
      fresherCategory: 'not_fresher_eligible',
      isUnspecified: false,
      isAmbiguous: true,
      summary: 'Targets other graduating batch students exclusively. 2026 graduating batch candidates are ineligible.',
      sourceQuote: quote || `Batch restriction in posting: "${t}".`,
      accepts2026: false,
      acceptsFreshers: false,
      maxExperienceYears: 0,
    }
  }

  // Explicit 2026 Batch Program (Non-internship graduate programs)
  if (hasExplicit2026 && !isInternship) {
    return {
      level: '2026_graduate',
      label: 'Confirmed fresher/new-grad',
      fresherCategory: 'confirmed_fresher_new_grad',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Explicitly targets 2026 graduating university students.',
      sourceQuote: `Explicit 2026 graduating batch evidence: "${t}".`,
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 0,
    }
  }

  // 5. INTERNSHIP & CO-OP PROGRAMS
  if (isInternship) {
    const isNonSweInternship =
      /\b(?:procurement|purchasing|sourcing|buyer|supply chain|logistics|manufacturing|mechanical|civil|chemical|industrial|marketing|sales|talent|recruiting|human resources|hr|accounting|finance|legal|tax|content|copywriter|graphic|waste\s+management)\b/i.test(
        tLower
      )
    if (isNonSweInternship) {
      return {
        level: 'experience_not_specified',
        label: 'Manual review',
        fresherCategory: 'not_fresher_eligible',
        isUnspecified: false,
        isAmbiguous: true,
        summary: 'Non-software engineering internship (Procurement, Operations, Mechanical, or Non-Technical discipline). Excluded from software engineering catalog.',
        sourceQuote: `Title designates non-software discipline: "${t}".`,
        accepts2026: false,
        acceptsFreshers: false,
      }
    }

    const has2026Evidence = hasExplicit2026CohortEvidence(`${t} ${content}`)

    return {
      level: has2026Evidence ? '2026_graduate' : 'fresher_0_yoe',
      label: 'Internship — enrollment required',
      fresherCategory: 'eligible_internship',
      isUnspecified: false,
      isAmbiguous: false,
      summary: has2026Evidence
        ? 'Software engineering internship program explicitly accepting 2026 graduating batch students.'
        : 'Software engineering internship program. Requires active university student enrollment.',
      sourceQuote: has2026Evidence
        ? `Explicit 2026 internship evidence: "${t}".`
        : 'Student internship program requiring active student enrollment.',
      accepts2026: has2026Evidence,
      acceptsFreshers: true,
      maxExperienceYears: 0,
    }
  }

  // 6. NUMERIC ENTRY-LEVEL RANGES (0 YOE, 0-1 YOE, 0-2 YOE, 1-2 YOE, 1-3 YOE)
  if (statedMinYears !== undefined) {
    // Zero experience explicitly accepted (0 YOE / 0-1 YOE) -> Confirmed fresher
    if (statedMinYears === 0 && statedMaxYears !== undefined && statedMaxYears <= 1) {
      const has2026Evidence = hasExplicit2026CohortEvidence(`${t} ${content}`)

      return {
        level: has2026Evidence ? '2026_graduate' : 'fresher_0_yoe',
        label: 'Confirmed fresher/new-grad',
        fresherCategory: 'confirmed_fresher_new_grad',
        isUnspecified: false,
        isAmbiguous: false,
        summary: `Explicitly accepts zero-experience fresher candidates (${statedMinYears}–${statedMaxYears} YOE).`,
        sourceQuote: yoeQuote,
        accepts2026: has2026Evidence,
        acceptsFreshers: true,
        maxExperienceYears: statedMaxYears,
      }
    }

    // 0-2 YOE range -> Early-career
    if (statedMinYears === 0 && statedMaxYears !== undefined && statedMaxYears === 2) {
      return {
        level: '0_to_1_yoe',
        label: 'Early-career — experience required',
        fresherCategory: 'confirmed_0_to_2_yoe',
        isUnspecified: false,
        isAmbiguous: false,
        summary: `Accepts entry-level engineers (${statedMinYears}–${statedMaxYears} YOE).`,
        sourceQuote: yoeQuote,
        accepts2026: false,
        acceptsFreshers: true,
        maxExperienceYears: statedMaxYears,
      }
    }

    // Explicit 1+ years required (e.g. 1-2 YOE, 1-3 YOE) -> Prior experience required!
    if (statedMinYears >= 1 && statedMaxYears !== undefined && statedMaxYears <= 3) {
      return {
        level: statedMinYears === 1 ? '1_to_2_yoe' : '0_to_1_yoe',
        label: 'Early-career — experience required',
        fresherCategory: 'confirmed_0_to_2_yoe',
        isUnspecified: false,
        isAmbiguous: false,
        summary: `Explicitly requires ${statedMinYears}–${statedMaxYears} years prior software engineering experience. Prior experience is required.`,
        sourceQuote: yoeQuote,
        accepts2026: false,
        acceptsFreshers: false,
        maxExperienceYears: statedMaxYears,
      }
    }
  }

  // 7. NEW GRAD / GRADUATE PROGRAM (General degree holders, GETs)
  const isNewGradTitle =
    /\b(?:new\s*grad(?:uate)?|university\s*grad(?:uate)?|campus\s*grad(?:uate)?|college\s*grad(?:uate)?|campus\s*hire|graduate\s*software\s*engineer|graduate\s*(?:engineer\s*)?trainee|graduate\s*systems\s*engineer|graduate\s*developer|graduate\s*technical|university\s*graduate\s*software\s*engineer|graduate[\s-]level|graduate\s+program(?:me)?)\b/i.test(
      tLower
    )
  const isNewGradContent =
    !hasNegativeNewGradContext &&
    /\b(?:new\s*grad(?:uate)?|university\s*grad(?:uate)?|campus\s*grad(?:uate)?|college\s*grad(?:uate)?|graduate\s*software\s*engineer|recent\s*university\s*graduate|graduate\s*engineer\s*trainee|graduate\s+program(?:me)?)\b/i.test(
      content
    )
  if (isNewGradTitle || isNewGradContent) {
    const has2026Evidence = hasExplicit2026CohortEvidence(`${t} ${content}`)

    return {
      level: has2026Evidence ? '2026_graduate' : 'fresher_0_yoe',
      label: 'Confirmed fresher/new-grad',
      fresherCategory: 'confirmed_fresher_new_grad',
      isUnspecified: false,
      isAmbiguous: false,
      summary: has2026Evidence
        ? 'Explicitly targets 2026 graduating university students.'
        : 'Targets university graduates and entry-level degree holders with zero prior experience required.',
      sourceQuote: `Explicit graduate role: "${t}".`,
      accepts2026: has2026Evidence,
      acceptsFreshers: true,
      maxExperienceYears: 1,
    }
  }

  // 8. JUNIOR / ENTRY-LEVEL / ASSOCIATE / SDE I
  const isJuniorRole =
    /\b(?:junior|entry[\s-]level|associate\s+(?:software|developer|engineer|systems|qa|devops|data|platform|cloud|sre|technical\s+services|support|solution|solutions)|software\s+engineer\s+[i1]\b|sde[- ]?[i1]\b|swe[- ]?[i1]\b|sdet[- ]?[i1]\b|software\s+development\s+engineer\s+[i1]\b|early\s+career\s+software\s+engineer|software\s+engineer[,\s]+early\s+career)\b/i.test(
      tLower
    )
  if (isJuniorRole) {
    return {
      level: '0_to_1_yoe',
      label: 'Early-career — experience required',
      fresherCategory: 'confirmed_0_to_2_yoe',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Targets entry-level, junior, SDE I, and associate engineers (0–2 YOE). Prior experience or early career required.',
      sourceQuote: `Explicit entry-level title: "${t}".`,
      accepts2026: false,
      acceptsFreshers: true,
      maxExperienceYears: 2,
    }
  }

  // 9. AMBIGUITY / CONFLICTING STATEMENTS CHECK
  // e.g. "prior experience preferred but not required", "1-5 years"
  if (statedMinYears !== undefined && statedMaxYears !== undefined && statedMaxYears - statedMinYears >= 3) {
    return {
      level: 'experience_not_specified',
      label: 'Manual review',
      fresherCategory: 'experience_not_specified',
      isUnspecified: true,
      isAmbiguous: true,
      summary: `Broad or ambiguous experience range stated (${statedMinYears}–${statedMaxYears} years). Requires candidate manual review.`,
      sourceQuote: yoeQuote,
      accepts2026: false,
      acceptsFreshers: false,
    }
  }

  // 10. STRICT MANDATORY FALLBACK: EXPERIENCE NOT SPECIFIED
  // The posting does not state minimum or maximum years of experience.
  // Rule: NEVER assume qualification or silently treat as fresher-eligible.
  return {
    level: 'experience_not_specified',
    label: 'Experience not specified',
    fresherCategory: 'experience_not_specified',
    isUnspecified: true,
    isAmbiguous: false,
    summary: 'The posting does not state minimum or maximum years of experience. JobRadar does not assume qualification.',
    sourceQuote: 'Experience criteria omitted from source posting.',
    accepts2026: false,
    acceptsFreshers: false,
  }
}

/**
 * Derives the honest FresherCategory for any JobListing.
 * Uses cached field if present, otherwise evaluates the listing on the fly.
 */
export function classifyJobFresherCategory(job: Partial<JobListing>): FresherCategory {
  if (job.fresherCategory) return job.fresherCategory
  const res = evaluateCandidateEligibility(job.title || '', job.description || '')
  return res.fresherCategory
}

export type PrimaryEligibilityCategory =
  | 'confirmed_fresher_new_grad'
  | 'confirmed_0_to_2_yoe'
  | 'eligible_internship'
  | 'experience_not_specified'
  | 'excluded_over_2_yoe'
  | 'manual_review'
  | 'closed_unavailable'

/**
 * Shared classification contract across worker, manifest, tests, and UI.
 * Partitions every job into exactly one mutually exclusive and exhaustive category.
 */
export function classifyPrimaryEligibilityCategory(job: Partial<JobListing>): PrimaryEligibilityCategory {
  // 1. Quarantined / Closed / Unreachable
  if (
    job.verificationStatus === 'Closed' ||
    job.destinationType === 'unreachable' ||
    job.applyDestinationType === 'unreachable'
  ) {
    return 'closed_unavailable'
  }

  // 2. Ambiguous / Manual Review (Never silently admit to target feed)
  if (job.eligibility?.isAmbiguous || job.experienceLabel === 'Manual review') {
    return 'manual_review'
  }

  // 3. Excluded >2 YOE (Senior, Lead, Architect, or explicit >2 YOE requirements)
  const titleLower = (job.title || '').toLowerCase()
  const isIntern = hasInternshipEvidence(job)

  const isSeniorOrLeadTitle =
    !isIntern &&
    (/\b(?:senior|sr\.?|staff|principal|distinguished|fellow|chief|lead|director|head of|vp|vice\s+president|architect|manager)\b/i.test(titleLower) ||
     /\b(?:sde|swe|sdet|software\s+(?:development\s+)?engineer|developer|systems?\s+engineer|test\s+engineer|qa\s+engineer|engineer)\s*[-–—]?\s*(?:ii|iii|iv|v|2|3|4|5)\b/i.test(titleLower) ||
     /\b(?:level|lvl|l)[-\s]*(?:2|3|4|5|6)\b/i.test(titleLower))

  const isOver2 =
    job.experienceLevel === 'experienced_3_plus_yoe' ||
    (job.eligibility?.maxExperienceYearsRequired !== undefined && job.eligibility.maxExperienceYearsRequired > 2) ||
    job.fresherCategory === 'not_fresher_eligible' ||
    isSeniorOrLeadTitle
  if (isOver2) {
    return 'excluded_over_2_yoe'
  }

  // 4. Relevant SWE Internships
  if (isIntern) {
    return 'eligible_internship'
  }

  // 5. Confirmed Fresher / New-Grad
  const isFresher =
    job.fresherCategory === 'confirmed_fresher_new_grad' ||
    job.experienceLabel === 'Confirmed fresher/new-grad' ||
    job.experienceLevel === '2026_graduate' ||
    job.experienceLevel === 'fresher_0_yoe'
  if (isFresher) {
    return 'confirmed_fresher_new_grad'
  }

  // 6. Confirmed 0-2 YOE (Early-career)
  const is0to2 =
    job.fresherCategory === 'confirmed_0_to_2_yoe' ||
    job.experienceLevel === '0_to_1_yoe' ||
    job.experienceLevel === '1_to_2_yoe' ||
    job.experienceLabel === 'Early-career — experience required'
  if (is0to2) {
    return 'confirmed_0_to_2_yoe'
  }

  // 7. Experience Not Specified
  const isUnspec =
    job.isExperienceUnspecified ||
    job.fresherCategory === 'experience_not_specified' ||
    job.experienceLevel === 'experience_not_specified' ||
    job.experienceLabel === 'Experience not specified'
  if (isUnspec) {
    return 'experience_not_specified'
  }

  // 8. Fallback to manual review (Never silently admit unknown active jobs)
  return 'manual_review'
}

/**
 * Shared predicate for whether a role qualifies for the entry-level target feed.
 * Strictly checks that the role falls into one of the 4 mutually exclusive target categories.
 */
export function isTargetEligibleRole(job: Partial<JobListing>): boolean {
  const category = classifyPrimaryEligibilityCategory(job)
  return (
    category === 'confirmed_fresher_new_grad' ||
    category === 'confirmed_0_to_2_yoe' ||
    category === 'eligible_internship' ||
    category === 'experience_not_specified'
  )
}

/**
 * Predicate for 2026 Graduating Batch eligibility.
 * Evaluates whether a role is open to candidates graduating in 2026.
 *
 * CRITICAL AUDIT RULE:
 * A fresh-graduate label alone must NOT establish 2026 batch eligibility.
 * Requires explicit evidence that the role accepts the 2026 graduating batch
 * (e.g., explicit batch indicator, 2026 graduation year in title/text, or accepts2026Grads flag).
 */
export function is2026GradEligible(job: Partial<JobListing>): boolean {
  if (job.verificationStatus === 'Closed') return false
  if (job.destinationType === 'unreachable' || job.applyDestinationType === 'unreachable') return false
  if (job.experienceLevel === 'experienced_3_plus_yoe') return false
  if (job.fresherCategory === 'not_fresher_eligible') return false

  // Senior/Lead or >2 YOE roles cannot be 2026 graduate eligible
  const title = job.title || ''
  const titleLower = title.toLowerCase()
  const isIntern = job.employmentType === 'internship' || /\b(?:intern|internship|co-op)\b/i.test(titleLower)
  const isSeniorOrLead =
    !isIntern &&
    (/\b(?:senior|sr\.?|staff|principal|distinguished|fellow|chief|lead|director|head of|vp|vice\s+president|architect|manager)\b/i.test(titleLower) ||
      /\b(?:sde|swe|sdet|software\s+(?:development\s+)?engineer|developer|systems?\s+engineer|test\s+engineer|qa\s+engineer|engineer)\s*[-–—]?\s*(?:ii|iii|iv|v|2|3|4|5)\b/i.test(titleLower) ||
      /\b(?:level|lvl|l)[-\s]*(?:2|3|4|5|6)\b/i.test(titleLower))

  if (isSeniorOrLead) return false
  if (job.eligibility?.maxExperienceYearsRequired !== undefined && job.eligibility.maxExperienceYearsRequired > 2) {
    return false
  }

  // Must have explicit 2026 cohort evidence in title, description, or verified sourceQuote
  const fullText = `${title} ${job.description || ''} ${job.eligibility?.sourceQuote || ''} ${job.eligibility?.summary || ''} ${job.experienceLabel || ''}`
  return hasExplicit2026CohortEvidence(fullText)
}

/**
 * Predicate for confirmed 0-YOE fresher/new-grad roles.
 *
 * Keep this aligned with DiscoverView's confirmedFresher metric:
 * internships (which may set acceptsFreshers=true for student eligibility)
 * belong only in the separate internship category, not the graduate fresher
 * shortcut. Derive the category when older records do not store it.
 */
export function isFresherEligible(job: Partial<JobListing>): boolean {
  // Use the same mutually exclusive category partition as the rest of the
  // eligibility system. This preserves explicit legacy experienceLevel data
  // while ensuring internship classification takes precedence.
  if (classifyPrimaryEligibilityCategory(job) !== 'confirmed_fresher_new_grad' || isInternshipEligible(job)) {
    return false
  }

  // A cached graduate label can survive a later, conflicting classification.
  if (
    job.isExperienceUnspecified ||
    job.experienceLevel === 'experience_not_specified' ||
    job.fresherCategory === 'experience_not_specified' ||
    job.experienceLabel === 'Experience not specified' ||
    job.experienceLevel === '1_to_2_yoe' ||
    job.fresherCategory === 'confirmed_0_to_2_yoe' ||
    job.experienceLabel === 'Early-career — experience required' ||
    job.eligibility?.acceptsFreshers === false
  ) return false

  // A fresher label cannot override a positive experience requirement unless
  // the employer explicitly says freshers are accepted.
  if (
    job.eligibility?.maxExperienceYearsRequired !== undefined &&
    job.eligibility.maxExperienceYearsRequired > 0 &&
    !job.eligibility.acceptsFreshers
  ) {
    return false
  }

  return true
}

/**
 * Predicate for early-career roles with 0–2 years of experience.
 */
export function is0To2YoeEligible(job: Partial<JobListing>): boolean {
  if (job.verificationStatus === 'Closed') return false
  const cat = job.fresherCategory || classifyJobFresherCategory(job)
  return (
    cat === 'confirmed_0_to_2_yoe' ||
    job.experienceLevel === '0_to_1_yoe' ||
    job.experienceLevel === '1_to_2_yoe'
  )
}

/**
 * Predicate for relevant software engineering internships.
 */
export function isInternshipEligible(job: Partial<JobListing>): boolean {
  if (job.verificationStatus === 'Closed') return false
  const cat = job.fresherCategory || classifyJobFresherCategory(job)
  return cat === 'eligible_internship' || hasInternshipEvidence(job)
}

/**
 * Predicate for jobs whose experience requirements are omitted or not specified.
 */
export function isUnspecifiedExpEligible(job: Partial<JobListing>): boolean {
  if (job.verificationStatus === 'Closed') return false
  const cat = job.fresherCategory || classifyJobFresherCategory(job)
  return (
    cat === 'experience_not_specified' ||
    job.isExperienceUnspecified === true ||
    job.experienceLevel === 'experience_not_specified'
  )
}



