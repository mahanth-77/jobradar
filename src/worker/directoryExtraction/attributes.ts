import { parseFragment, type DefaultTreeAdapterTypes as Dom } from 'parse5'
import type { EmploymentType, JobListing, WorkArrangement } from '../../types/job'

const employmentTypes = new Map<string, EmploymentType>([
  ['fulltime', 'full_time'], ['intern', 'internship'], ['internship', 'internship'],
  ['graduateprogram', 'graduate_program'], ['graduateprogramme', 'graduate_program'],
  ['apprentice', 'apprenticeship'], ['apprenticeship', 'apprenticeship'],
])
const arrangements = new Map<string, WorkArrangement>([
  ['onsite', 'on_site'], ['hybrid', 'hybrid'], ['remote', 'remote'], ['telecommute', 'remote'],
])
const key = (value: unknown) => typeof value === 'string' ? value.toLowerCase().replace(/[\s_-]+/g, '') : ''

export function employmentAttributes(employment: unknown, workplace: unknown) {
  const values = (Array.isArray(employment) ? employment : [employment]).map(value => employmentTypes.get(key(value)))
  const employmentType = values[0] && values.every(value => value === values[0]) ? values[0] : 'unspecified'
  const workArrangement = arrangements.get(key(workplace)) ?? 'unspecified'
  // A remote or hybrid schedule does not establish a country authorization.
  return { employmentType, workArrangement, remoteEligibility: workArrangement === 'on_site' ? 'not_remote' : 'unspecified' } as const
}

export function cleanDescription(html?: string) {
  if (!html) return ''
  const root = parseFragment(html)
  const pending: Array<Dom.Node | string> = [root]
  const output: string[] = []
  while (pending.length) {
    const node = pending.pop()!
    if (typeof node === 'string') output.push(node)
    else if ('value' in node) output.push(node.value)
    else if ('childNodes' in node) {
      const tag = 'tagName' in node ? node.tagName : ''
      if (['script', 'style', 'template', 'noscript'].includes(tag)) continue
      const separate = ['br', 'p', 'div', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'section', 'tr'].includes(tag)
      if (separate) {
        output.push('\n')
        pending.push('\n')
      }
      for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i])
    }
  }
  return output.join('').replace(/[^\S\n]+/g, ' ').replace(/\n\s*\n/g, '\n').trim()
}

type Experience = Pick<JobListing, 'experienceLevel' | 'experienceLabel' | 'isExperienceUnspecified' | 'fresherCategory' | 'eligibility'>
const amount = '(\\d{1,2})(?:\\s*(?:to|[-–—])\\s*(\\d{1,2}))?\\s*(\\+)?'
const dedicated = new RegExp('^(?:exp(?:erience)?\\.?[:\\s]*)?' + amount + '\\s*(?:years?|yrs?|yoe)\\.?$', 'i')
// Require an explicit applicant requirement. General prose about company age,
// team experience, benefits, or preferred qualifications has no numeric authority.
const requirement = new RegExp('^\\s*(?:[-•]\\s*)?(?:(?:you (?:have|must have|need)|must have|requires?|required:?|minimum(?: of)?|at least)\\s+)' +
  '(?:(?:a )?minimum(?: of)?\\s+|at least\\s+)?' + amount +
  '\\s*(?:years?|yrs?)\\s+(?:of\\s+)?(?:[\\w+.#/-]+\\s+){0,6}experience\\b', 'i')

export function experienceAttributes(experience: string, description: string): Experience {
  const stated = experience.trim()
  const matches = [dedicated.exec(stated), ...description.split(/\n|(?<=[.!?])\s+/)
    .filter(line => !/\b(?:preferred|nice to have|optional|not required)\b/i.test(line))
    .map(line => requirement.exec(line))].filter((match): match is RegExpExecArray => match !== null)
  const ranges = new Map(matches.map(match => {
    const min = Number(match[1])
    const max = match[2] && !match[3] && !/\b(?:minimum|at least)\b/i.test(match[0])
      ? Number(match[2]) : undefined
    return [`${min}:${max ?? ''}`, { min, max, quote: match[0].trim() }] as const
  }))
  const [range] = ranges.values()
  const ambiguous = ranges.size > 1 || !!range && range.max !== undefined && range.max < range.min
  if (!range || ambiguous) return {
    experienceLevel: 'experience_not_specified', experienceLabel: ambiguous ? 'Manual review' : 'Experience not specified',
    isExperienceUnspecified: true, fresherCategory: 'experience_not_specified',
    eligibility: { summary: ambiguous ? 'Conflicting experience requirements need review.' : 'No unambiguous numeric experience requirement was confirmed.',
      sourceQuote: ambiguous ? matches.map(match => match[0].trim()).join(' / ').slice(0, 240) : '',
      accepts2026Grads: false, acceptsFreshers: false, isAmbiguous: ambiguous },
  }

  const { min, max, quote } = range
  const senior = min >= 3
  const early = max !== undefined && max <= 2
  const fresher = early && min === 0 && max <= 1
  return {
    experienceLevel: senior ? 'experienced_3_plus_yoe' : fresher ? 'fresher_0_yoe'
      : early ? min === 0 ? '0_to_1_yoe' : '1_to_2_yoe' : 'experience_not_specified',
    experienceLabel: senior ? 'Excluded >2 YOE' : fresher ? 'Confirmed fresher/new-grad'
      : early ? 'Early-career — experience required' : 'Manual review',
    isExperienceUnspecified: false,
    fresherCategory: senior ? 'not_fresher_eligible' : fresher ? 'confirmed_fresher_new_grad'
      : early ? 'confirmed_0_to_2_yoe' : 'experience_not_specified',
    eligibility: { summary: max === undefined ? `Source states ${min} years; no upper bound confirmed.`
      : `Source states ${min}–${max} years of experience.`, sourceQuote: quote,
      accepts2026Grads: false, acceptsFreshers: early && min === 0,
      maxExperienceYearsRequired: max, isAmbiguous: !senior && !early },
  }
}
