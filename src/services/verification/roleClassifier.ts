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

// Patterns that identify NON-technical, non-engineering functions.
// Even if these postings include words like "intern", "graduate", or "developer",
// they must be strictly excluded from the engineering catalog.
const NON_ENGINEERING_TITLE_PATTERNS = [
  // Sales & Business Development
  /\b(?:sales|account executive|account manager|business development|bdr|sdr|pre-sales|presales|revenue|commercial lead|sales enablement)\b/i,
  // HR & Recruiting
  /\b(?:hr|human resources|recruiter|recruiting|talent acquisition|people partner|people operations|people ops|sourcer|workplace experience)\b/i,
  // Marketing & Communications
  /\b(?:marketing|brand|communications|pr lead|copywriter|content creator|social media|growth marketer|seo specialist|creative director)\b/i,
  // Legal & Compliance
  /\b(?:legal|counsel|attorney|paralegal|compliance officer|contract manager|regulatory)\b/i,
  // Finance, Accounting & Tax
  /\b(?:finance|accountant|accounting|payroll|tax analyst|billing operations|accounts payable|accounts receivable|controller)\b/i,
  // Customer Support & Operations (Non-engineering)
  /\b(?:customer support|support specialist|customer success manager|customer experience associate|executive assistant|office manager|facilities)\b/i,
  // Procurement, Supply Chain & Logistics
  /\b(?:procurement|purchasing|sourcing|buyer|supply chain|logistics|inventory|materials management)\b/i,
  // Non-Software Engineering Disciplines (Mechanical, Manufacturing, Civil, Chemical, Plant, Lab Operations)
  /\b(?:mechanical|civil|chemical|industrial|manufacturing|automotive\s+body|chassis|powertrain|plant|ehs|environmental|waste\s+management|lab\s+operations)\b/i,
  /\b(?:administration\s+engineer|administrative\s+engineer)\b/i,
]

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

  // 1. Strict Exclusion Check: Check if title is explicitly in a non-engineering discipline
  for (const pattern of NON_ENGINEERING_TITLE_PATTERNS) {
    if (pattern.test(tLower)) {
      // Edge-case exception: "Sales Engineer" or "Solutions Engineer" with heavy coding
      // However, per product spec, sales/business dev positions must be excluded from strict SE catalog
      return {
        isSoftwareEngineering: false,
        category: 'non_technical',
        reason: `Excluded non-engineering discipline matching pattern: ${pattern.source}`,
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

  // SDET / QA Automation
  const isQA = /\b(?:sdet|qa automation|quality engineer|test automation|automation engineer|software test engineer)\b/i.test(tLower)
  if (isQA) {
    return {
      isSoftwareEngineering: true,
      category: 'sdet_qa_automation',
      reason: 'SDET / Quality Assurance Automation engineering role.',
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
