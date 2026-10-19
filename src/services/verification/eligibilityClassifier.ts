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
    /(?:(?:minimum|at\s*least|requires?)\s+)?(\d+)(?:\s*(?:to|-)\s*(\d+))?\s*\+?\s*years?(?:\s+of)?(?:\s+[^.,\n]{0,80}?(?:experience|designing|building|working|development|engineering|industry))?/i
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

  // 2. CONTRADICTION CHECK: Title mentions "New Grad" or "Junior", but description requires >= 3 YOE
  // (Internships are student programs and never require 3+ YOE)
  const isInternship = /\b(?:intern|internship|co-op|industrial\s+trainee)\b/i.test(tLower) || /\binternship program\b/i.test(content)
  if (!isInternship && statedMinYears !== undefined && statedMinYears >= 3) {
    const hasMisleadingEntryTitle = /\b(?:new\s*grad|graduate|junior|entry[\s-]level|associate|sde[- ]?[i1]|software\s+engineer\s+[i1])\b/i.test(tLower)
    return {
      level: 'experienced_3_plus_yoe',
      label: `${statedMinYears}+ YOE (Senior / Mid)`,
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

  // 3. SENIORITY IN TITLE CHECK (Senior, Staff, Principal, Lead, Architect, Director, Manager)
  const isSeniorTitle =
    /\b(?:senior|sr\.?|staff|principal|lead|director|head of|vp|architect|manager)\b/i.test(tLower) &&
    !/\b(?:intern|internship|co-op)\b/i.test(tLower)
  if (isSeniorTitle) {
    return {
      level: 'experienced_3_plus_yoe',
      label: 'Senior / Experienced',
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
      label: 'Mid / Senior Level (L2+ / SDE II+)',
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
  // Explicit 2026 Batch
  const grad2026Match = plainTextContent.match(
    /(?:2026\s*(?:and\s*2025\s*)?graduate|graduating\s*in\s*2026|class\s*of\s*2026|2026\s*batch)/i
  )
  if (grad2026Match || (tLower.includes('graduate') && tLower.includes('2026'))) {
    const qIndex = grad2026Match ? grad2026Match.index || 0 : 0
    const quote = plainTextContent.slice(Math.max(0, qIndex - 25), qIndex + 120).replace(/\s+/g, ' ').trim()
    return {
      level: '2026_graduate',
      label: '2026 Batch Eligible',
      fresherCategory: 'confirmed_fresher_new_grad',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Explicitly targets 2026 graduating university students.',
      sourceQuote: quote || 'Graduate software engineering program accepting 2026 graduates.',
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 0,
    }
  }

  // Explicit 2027 Only Restriction Check
  const grad2027Match = plainTextContent.match(
    /(?:2027\s*graduate|graduating\s*in\s*2027|class\s*of\s*2027|2027\s*batch)/i
  )
  if (grad2027Match && !tLower.includes('2026') && !content.includes('2026')) {
    const qIndex = grad2027Match ? grad2027Match.index || 0 : 0
    const quote = plainTextContent.slice(Math.max(0, qIndex - 25), qIndex + 120).replace(/\s+/g, ' ').trim()
    return {
      level: 'experience_not_specified',
      label: '2027 Batch Only (Not 2026)',
      fresherCategory: 'not_fresher_eligible',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Targets 2027 batch students exclusively. 2026 graduating batch candidates are ineligible.',
      sourceQuote: quote,
      accepts2026: false,
      acceptsFreshers: false,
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
        label: 'Non-SWE Internship (Excluded)',
        fresherCategory: 'not_fresher_eligible',
        isUnspecified: false,
        isAmbiguous: false,
        summary: 'Non-software engineering internship (Procurement, Operations, Mechanical, or Non-Technical discipline). Excluded from software engineering catalog.',
        sourceQuote: `Title designates non-software discipline: "${t}".`,
        accepts2026: false,
        acceptsFreshers: false,
      }
    }

    const requiresEnrollment =
      /\b(?:enrolled|returning to school|active(?:ly)? enrolled|currently enrolled|student enrollment)\b/i.test(content)
    return {
      level: '2026_graduate',
      label: requiresEnrollment ? 'Internship (Enrolled Students)' : 'Internship (Student)',
      fresherCategory: 'eligible_internship',
      isUnspecified: false,
      isAmbiguous: false,
      summary: requiresEnrollment
        ? 'Internship requiring active university student enrollment.'
        : 'Student internship / co-op opportunity for enrolled university students.',
      sourceQuote: 'Student internship program for enrolled university students.',
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 0,
    }
  }

  // 6. NUMERIC ENTRY-LEVEL RANGES (0 YOE, 0-1 YOE, 0-2 YOE, 1-2 YOE)
  if (statedMinYears !== undefined) {
    if (statedMinYears === 0 && statedMaxYears !== undefined && statedMaxYears <= 1) {
      return {
        level: 'fresher_0_yoe',
        label: 'Fresher (0 YOE)',
        fresherCategory: 'confirmed_fresher_new_grad',
        isUnspecified: false,
        isAmbiguous: false,
        summary: `Accepts entry-level candidates (${statedMinYears}–${statedMaxYears} YOE).`,
        sourceQuote: yoeQuote,
        accepts2026: true,
        acceptsFreshers: true,
        maxExperienceYears: statedMaxYears,
      }
    }

    if (statedMinYears <= 1 && statedMaxYears !== undefined && statedMaxYears <= 2) {
      return {
        level: '0_to_1_yoe',
        label: statedMaxYears === 2 ? '0–2 YOE (Fresher Friendly)' : '0–1 YOE',
        fresherCategory: 'confirmed_0_to_2_yoe',
        isUnspecified: false,
        isAmbiguous: false,
        summary: `Requires entry-level engineering experience (${statedMinYears}–${statedMaxYears} YOE).`,
        sourceQuote: yoeQuote,
        accepts2026: true,
        acceptsFreshers: true,
        maxExperienceYears: statedMaxYears,
      }
    }

    if (statedMinYears <= 2 && statedMaxYears !== undefined && statedMaxYears <= 2) {
      return {
        level: '1_to_2_yoe',
        label: '1–2 YOE',
        fresherCategory: 'confirmed_0_to_2_yoe',
        isUnspecified: false,
        isAmbiguous: false,
        summary: 'Requires 1–2 years practical software development experience.',
        sourceQuote: yoeQuote,
        accepts2026: true,
        acceptsFreshers: true,
        maxExperienceYears: statedMaxYears,
      }
    }
  }

  // 7. NEW GRAD / GRADUATE PROGRAM (General degree holders, GETs)
  const isNewGradTitle =
    /\b(?:new\s*grad(?:uate)?|university\s*grad(?:uate)?|campus\s*grad(?:uate)?|college\s*grad(?:uate)?|campus\s*hire|graduate\s*software\s*engineer|graduate\s*(?:engineer\s*)?trainee|graduate\s*systems\s*engineer|graduate\s*developer|graduate\s*technical|university\s*graduate\s*software\s*engineer|graduate[\s-]level|graduate\s+program(?:me)?)\b/i.test(
      tLower
    )
  const hasNegativeNewGradContext =
    /\b(?:do\s*not\s*apply|please\s*do\s*not\s*apply|not\s*open\s*to\s*(?:new\s*grads?|interns?)|not\s*accepting\s*(?:new\s*grads?|interns?))\b/i.test(
      content
    )
  const isNewGradContent =
    !hasNegativeNewGradContext &&
    /\b(?:new\s*grad(?:uate)?|university\s*grad(?:uate)?|campus\s*grad(?:uate)?|college\s*grad(?:uate)?|graduate\s*software\s*engineer|recent\s*university\s*graduate|graduate\s*engineer\s*trainee|graduate\s+program(?:me)?)\b/i.test(
      content
    )
  if (isNewGradTitle || isNewGradContent) {
    return {
      level: '2026_graduate',
      label: 'Graduate / New Grad',
      fresherCategory: 'confirmed_fresher_new_grad',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Targets university graduates and entry-level degree holders.',
      sourceQuote: `Explicit graduate role: "${t}".`,
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 1,
    }
  }

  // 8. JUNIOR / ENTRY-LEVEL / ASSOCIATE / SDE I / EARLY CAREER ROLES
  const isJuniorRole =
    /\b(?:junior|entry[\s-]level|associate\s+(?:software|developer|engineer|systems|qa|devops|data|platform|cloud|sre|technical\s+services|support|solution|solutions)|software\s+engineer\s+[i1]\b|sde[- ]?[i1]\b|swe[- ]?[i1]\b|sdet[- ]?[i1]\b|software\s+development\s+engineer\s+[i1]\b|early\s+career\s+software\s+engineer|software\s+engineer[,\s]+early\s+career)\b/i.test(
      tLower
    ) ||
    /\b0[-–—]2\s*years?(?:\s*of)?\s*(?:experience)?\b/i.test(tLower) ||
    /\b(?:entry[\s-]level\s+(?:software|developer|engineer)|junior\s+(?:software|developer|engineer)|early\s+career\s+(?:software|developer|engineer))\b/i.test(
      content
    )
  if (isJuniorRole) {
    return {
      level: '0_to_1_yoe',
      label: 'Entry-Level / Junior (0–2 YOE)',
      fresherCategory: 'confirmed_0_to_2_yoe',
      isUnspecified: false,
      isAmbiguous: false,
      summary: 'Targets entry-level, junior, SDE I, and associate engineers (0–2 YOE).',
      sourceQuote: `Explicit entry-level title: "${t}".`,
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 2,
    }
  }

  // 9. AMBIGUITY / CONFLICTING STATEMENTS CHECK
  // e.g. "prior experience preferred but not required", "1-5 years"
  if (statedMinYears !== undefined && statedMaxYears !== undefined && statedMaxYears - statedMinYears >= 3) {
    return {
      level: 'experience_not_specified',
      label: 'Needs Review (Ambiguous)',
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
