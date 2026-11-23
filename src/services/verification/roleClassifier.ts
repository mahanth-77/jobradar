/**
 * Production-grade Software Engineering Role Relevance Classifier.
 * 
 * Accurately includes software development and closely related engineering roles
 * while strictly excluding unrelated Sales, HR, Recruiting, Marketing, Finance,
 * Operations, Customer Support, and Business Development positions.
 */

export interface RoleClassificationResult {
  isSoftwareEngineering: boolean
  category:
    | 'software_engineer'
    | 'java_backend'
    | 'backend_developer'
    | 'fullstack_developer'
    | 'frontend_developer'
    | 'mobile_engineer'
    | 'devops_platform'
    | 'sdet_qa_automation'
    | 'internship_graduate_program'
    | 'non_technical'
  reason: string
}

// Absolute business-function exclusions. These are never overridden by a
// software token in the title or by description text.
const ABSOLUTE_BUSINESS_TITLE_PATTERNS = [
  /\b(?:sales|account executive|account manager|business development|bdr|sdr|pre-sales|presales|revenue|commercial lead|sales enablement)\b/i,
  /\b(?:hr|human resources|recruiter|recruiting|talent acquisition|people partner|people operations|people ops|sourcer|workplace experience)\b/i,
  /\b(?:marketing|brand|communications|pr lead|copywriter|content creator|social media|growth marketer|seo specialist|creative director)\b/i,
  /\b(?:legal|counsel|attorney|paralegal|compliance officer|contract manager|regulatory)\b/i,
  /\b(?:finance|accountant|accounting|payroll|tax analyst|billing operations|accounts payable|accounts receivable|controller)\b/i,
  /\b(?:customer support|support specialist|customer success manager|customer experience associate|executive assistant|office manager|facilities)\b/i,
  /\b(?:procurement|purchasing|sourcing|buyer|supply chain|logistics|inventory|materials management)\b/i,
  /\b(?:administration\s+engineer|administrative\s+engineer)\b/i,
  /\b(?:quality inspector|quality control|manufacturing quality|manual inspection)\b/i,
]

// Discipline exclusions. Overridden only by an explicit software-engineering title.
const DISCIPLINE_TITLE_PATTERNS = [
  /\b(?:mechanical|civil|chemical|industrial|manufacturing|automotive\s+body|chassis|powertrain|plant|ehs|environmental|waste\s+management|lab\s+operations)\b/i,
]

const EXPLICIT_SOFTWARE_TITLE =
  /\b(?:software(?:\s+(?:engineer|developer|engineering|architect|development))?|sde|swe|programmer)\b/i

// Non-engineering department patterns
const NON_ENGINEERING_DEPT_PATTERNS = [
  /^(?:sales|marketing|legal|finance|accounting|people|human resources|talent|hr|recruiting|customer success|operations|facilities|administrative)$/i,
]

export function isSoftwareEngineeringRole(
  title: string,
  departmentName?: string,
  descriptionText?: string
): RoleClassificationResult {
  const t = title.trim()
  const tLower = t.toLowerCase()
  const dLower = (departmentName || '').trim().toLowerCase()
  const descSample = (descriptionText || '').slice(0, 500).toLowerCase()

  // 1. Absolute business exclusions. A software token or description cannot override these.
  for (const pattern of ABSOLUTE_BUSINESS_TITLE_PATTERNS) {
    if (pattern.test(tLower)) {
      return {
        isSoftwareEngineering: false,
        category: 'non_technical',
        reason: `Excluded business function matching pattern: ${pattern.source}`,
      }
    }
  }

  // 2. Discipline exclusions, unless the title explicitly identifies software engineering.
  const hasExplicitSoftwareTitle = EXPLICIT_SOFTWARE_TITLE.test(tLower)
  if (!hasExplicitSoftwareTitle) {
    for (const pattern of DISCIPLINE_TITLE_PATTERNS) {
      if (pattern.test(tLower)) {
        return {
          isSoftwareEngineering: false,
          category: 'non_technical',
          reason: `Excluded non-software engineering discipline matching pattern: ${pattern.source}`,
        }
      }
    }
  }

  // If department is explicitly non-engineering and title does not explicitly contain core engineering keywords
  if (dLower && NON_ENGINEERING_DEPT_PATTERNS.some(p => p.test(dLower))) {
    const hasExplicitDevKeyword = /\b(?:software|developer|programmer|sde|swe|backend|frontend|fullstack|devops|sdet)\b/i.test(tLower)
    if (!hasExplicitDevKeyword) {
      return {
        isSoftwareEngineering: false,
        category: 'non_technical',
        reason: `Excluded non-engineering department: ${departmentName}`,
      }
    }
  }

  // 2. Identify Internships & Graduate Engineering Programs
  const isIntern = /\b(?:intern|internship|co-op|apprentice|student)\b/i.test(tLower)
  const isGraduateProgram = /\b(?:graduate program|campus hire|university graduate|graduate engineer trainee|graduate trainee|graduate engineer)\b/i.test(tLower)

  // 3. Specialized Role Classifications
  // Java Backend / Spring Boot
  const isJava =
    /\b(?:java|spring boot|spring framework)\b/i.test(tLower) ||
    (/\bjava\b/i.test(tLower) && /\b(?:backend|developer|engineer|software)\b/i.test(tLower))
  if (isJava) {
    return {
      isSoftwareEngineering: true,
      category: 'java_backend',
      reason: 'Java Backend / Spring Boot software engineering role.',
    }
  }

  // Backend Developer
  const isBackend = /\b(?:back[\s-]end|backend|server|distributed systems|api developer)\b/i.test(tLower)
  if (isBackend) {
    return {
      isSoftwareEngineering: true,
      category: 'backend_developer',
      reason: 'Backend software developer / distributed systems engineer.',
    }
  }

  // Full-Stack Developer
  const isFullstack = /\b(?:full[\s-]stack|fullstack|web engineer|web developer)\b/i.test(tLower)
  if (isFullstack) {
    return {
      isSoftwareEngineering: true,
      category: 'fullstack_developer',
      reason: 'Full-stack software engineering role.',
    }
  }

  // Frontend Developer
  const isFrontend = /\b(?:front[\s-]end|frontend|ui engineer|ui developer|react developer|web frontend)\b/i.test(tLower)
  if (isFrontend) {
    return {
      isSoftwareEngineering: true,
      category: 'frontend_developer',
      reason: 'Frontend software engineering role.',
    }
  }

  // Mobile Engineer
  const isMobile = /\b(?:mobile|android|ios|flutter|react native)\b/i.test(tLower)
  if (isMobile) {
    return {
      isSoftwareEngineering: true,
      category: 'mobile_engineer',
      reason: 'Mobile application software engineering role.',
    }
  }

  // DevOps / Platform / Cloud / SRE
  const isDevOps =
    /\b(?:devops|sre|site reliability|cloud engineer|platform engineer|infrastructure engineer|systems engineer|linux kernel|kernel)\b/i.test(
      tLower
    )
  if (isDevOps) {
    return {
      isSoftwareEngineering: true,
      category: 'devops_platform',
      reason: 'DevOps / Platform / Site Reliability engineering role.',
    }
  }

  // SDET / QA / software test engineering. Narrow: not manufacturing QC or support.
  const isQA = /\b(?:sdet|qa automation|quality engineer|quality assurance engineer|qa engineer|test automation|automation engineer|software test engineer|test engineer)\b/i.test(tLower)
  if (isQA) {
    return {
      isSoftwareEngineering: true,
      category: 'sdet_qa_automation',
      reason: 'SDET / Quality Assurance / software test engineering role.',
    }
  }

  // Non-software security titles. Narrow: does not reject an explicit software/application security title.
  const isNonSoftwareSecurityTitle =
    /\b(?:physical|corporate|facilities)\s+security\b/i.test(tLower) ||
    /\bloss prevention(?:\s+security)?\b/i.test(tLower)
  const hasSoftwareSecurityEvidence =
    /\b(?:software|application|appsec|product security|cybersecurity|information security)\b/i.test(tLower)
  if (isNonSoftwareSecurityTitle && !hasSoftwareSecurityEvidence) {
    return {
      isSoftwareEngineering: false,
      category: 'non_technical',
      reason: 'Excluded non-software security title.',
    }
  }

  // Application / software security engineering
  const isSecurity = /\b(?:application security|appsec|software security|product security|security engineer|cybersecurity engineer|information security engineer)\b/i.test(tLower)
  if (isSecurity) {
    return {
      isSoftwareEngineering: true,
      category: 'software_engineer',
      reason: 'Application or software security engineering role.',
    }
  }

  // Database engineering
  const isDatabase = /\b(?:database|db)\s+(?:engineer|developer)\b/i.test(tLower) || /\bdatabase infrastructure engineer\b/i.test(tLower)
  if (isDatabase) {
    return {
      isSoftwareEngineering: true,
      category: 'software_engineer',
      reason: 'Database software engineering role.',
    }
  }

  // Member of Technical Staff, founding engineer, software architect, distinguished engineer
  const isSpecialistSwe = /\b(?:member of technical staff|mts|founding(?:\s+software)?\s+engineer|(?:software|application)\s+architect|distinguished(?:\s+software)?\s+engineer)\b/i.test(tLower)
  if (isSpecialistSwe) {
    return {
      isSoftwareEngineering: true,
      category: 'software_engineer',
      reason: 'Specialist software engineering title.',
    }
  }

  // Language-specific software engineers (Java is handled above)
  const isLanguageEngineer = /\b(?:python|golang|rust|kotlin|scala|ruby|typescript|javascript|c\+\+|c#)\s+(?:engineer|developer)\b/i.test(tLower) || /\bgo\s+(?:engineer|developer)\b/i.test(tLower)
  if (isLanguageEngineer) {
    return {
      isSoftwareEngineering: true,
      category: 'software_engineer',
      reason: 'Language-specific software engineering role.',
    }
  }

  // General Software Engineering / SDE
  const isGeneralSWE =
    /\b(?:software engineer(?: [i1])?|software development engineer(?: [i1])?|sde[- ]?[i1]|swe[- ]?[i1]|associate software engineer|graduate software engineer|graduate engineer trainee|software developer|programmer|developer tools|compiler|firmware)\b/i.test(
      tLower
    ) ||
    (tLower.includes('engineer') && (dLower.includes('software') || /\b(?:software|developer|programmer|systems?|code|web|cloud|platform|embedded|firmware|iot|automation|api|backend|frontend|fullstack|data|ml|ai)\b/i.test(tLower))) ||
    /\b(?:data engineer|analytics engineer|ml engineer|machine learning engineer|ai engineer)\b/i.test(tLower)

  if (isGeneralSWE) {
    if (isIntern || isGraduateProgram) {
      return {
        isSoftwareEngineering: true,
        category: 'internship_graduate_program',
        reason: 'Technical internship or graduate software engineering program.',
      }
    }
    return {
      isSoftwareEngineering: true,
      category: 'software_engineer',
      reason: 'Standard software development engineering role.',
    }
  }

  // If internship / student in an engineering department or description mentions code/software
  if (isIntern || isGraduateProgram) {
    if (dLower.includes('engineering') || dLower.includes('software') || dLower.includes('technology') || descSample.includes('software')) {
      return {
        isSoftwareEngineering: true,
        category: 'internship_graduate_program',
        reason: 'Technical student internship / graduate program.',
      }
    }
    return {
      isSoftwareEngineering: false,
      category: 'non_technical',
      reason: 'Non-technical student internship (not in software engineering).',
    }
  }

  // Default: Not identified as a software development role
  return {
    isSoftwareEngineering: false,
    category: 'non_technical',
    reason: 'Role title and department do not match software engineering requirements.',
  }
}
