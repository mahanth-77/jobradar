import { expect, it } from 'vitest'
import { employmentAttributes, experienceAttributes } from './attributes'
import { evaluateIndiaEligibility } from '../../services/verification/eligibilityClassifier'

it('uses only explicitly supported employment and workplace values', () => {
  expect(employmentAttributes('part time', undefined)).toEqual({
    employmentType: 'unspecified', workArrangement: 'unspecified', remoteEligibility: 'unspecified',
  })
  expect(employmentAttributes(['Full-time', 'Internship'], undefined).employmentType).toBe('unspecified')
  expect(employmentAttributes('Internship', 'telecommute')).toEqual({
    employmentType: 'internship', workArrangement: 'remote', remoteEligibility: 'unspecified',
  })
  expect(employmentAttributes(undefined, 'On-site')).toEqual({
    employmentType: 'unspecified', workArrangement: 'on_site', remoteEligibility: 'not_remote',
  })
  expect(evaluateIndiaEligibility({ location: 'Pune, India', workArrangement: 'remote', remoteEligibility: 'unspecified' }))
    .toMatchObject({ status: 'remote_authorization_unclear', isIndiaEligible: false })
  expect(evaluateIndiaEligibility({ location: 'Pune, India', workArrangement: 'unspecified' })).toMatchObject({
    status: 'manual_review', isIndiaEligible: false, label: 'Work arrangement unspecified',
  })
})

it('does not turn open-ended experience into a maximum', () => {
  const result = experienceAttributes('Exp. 5+ yrs', '')
  expect(result).toMatchObject({ experienceLevel: 'experienced_3_plus_yoe',
    eligibility: { sourceQuote: 'Exp. 5+ yrs', acceptsFreshers: false } })
  expect(result.eligibility.maxExperienceYearsRequired).toBeUndefined()
  expect(experienceAttributes('', 'At least 1–2 years of experience.').eligibility.maxExperienceYearsRequired).toBeUndefined()
})

it('treats conflicting ranges and preferred qualifications conservatively', () => {
  expect(experienceAttributes('Exp. 0–2 yrs', 'Must have 5 years of relevant experience.')).toMatchObject({
    experienceLevel: 'experience_not_specified', experienceLabel: 'Manual review', eligibility: { isAmbiguous: true },
  })
  expect(experienceAttributes('', 'Minimum 2 years of experience preferred.').isExperienceUnspecified).toBe(true)
  expect(experienceAttributes('', 'Must have 2 years of experience.')).toMatchObject({
    experienceLabel: 'Manual review', eligibility: { acceptsFreshers: false },
  })
})
