import { describe, expect, it } from 'vitest'
import { isSoftwareEngineeringRole } from './roleClassifier'

const included = (title: string, department?: string, description?: string) => {
  const result = isSoftwareEngineeringRole(title, department, description)
  expect(result.isSoftwareEngineering, `${title} should be included`).toBe(true)
}

const excluded = (title: string, department?: string, description?: string) => {
  const result = isSoftwareEngineeringRole(title, department, description)
  expect(result.isSoftwareEngineering, `${title} should be excluded`).toBe(false)
}

describe('isSoftwareEngineeringRole', () => {
  it('includes genuine software engineering titles across seniority and specialty', () => {
    included('Application Security Engineer')
    included('Software Security Engineer')
    included('Security Engineer')
    included('Application Security Architect')
    included('Software Security Architect')
    included('Database Engineer')
    included('Member of Technical Staff')
    included('Founding Engineer')
    included('Software Architect')
    included('Distinguished Engineer')
    included('Python Engineer')
    included('QA Engineer')
    included('Test Engineer')
    included('Embedded Software Engineer')
    included('Infrastructure Software Engineer')
    included('Distributed Systems Engineer')
    included('Senior Software Engineer')
    included('Staff Software Engineer')
    included('Principal Software Engineer')
    included('Industrial Software Engineer')
    included('Mechanical Software Engineer')
    included('Civil Software Engineer')
  })

  it('preserves existing software role families', () => {
    included('Backend Engineer')
    included('Frontend Developer')
    included('Full-Stack Engineer')
    included('Java Engineer')
    included('SRE')
    included('Platform Engineer')
    included('Cloud Engineer')
    included('DevOps Engineer')
    included('SDET Automation Engineer')
    included('Data Engineer')
    included('ML Engineer')
    included('Firmware Engineer')
  })

  it('excludes unrelated business and non-software roles', () => {
    excluded('Sales Engineer')
    excluded('Sales Engineer', 'Engineering', 'Build software demos and write integration code')
    excluded('Mechanical Engineer')
    excluded('Civil Engineer')
    excluded('Chemical Engineer')
    excluded('Industrial Engineer')
    excluded('Administrative Engineer')
    excluded('Engineering Manager')
    excluded('Marketing Manager')
    excluded('HR Generalist')
    excluded('Manufacturing Quality Inspector')
    excluded('Customer Support Engineer')
    excluded('Physical Security Engineer')
    excluded('Corporate Security Engineer', 'Corporate Security')
    excluded('Facilities Security Engineer')
    excluded('Loss Prevention Security Engineer')
  })

  it('keeps explicit software security titles included despite an ambiguous modifier', () => {
    included('Corporate Application Security Engineer', 'Security')
    included('Software Security Engineer', 'Corporate Security')
    included('Application Security Architect')
  })

  it('lets an explicit software title override a discipline word, never a business exclusion', () => {
    included('Industrial Software Engineer')
    included('Mechanical Software Engineer')
    excluded('Mechanical Engineer')
    excluded('Industrial Engineer')
    excluded('Sales Engineer', undefined, 'This role builds software and writes code')
    excluded('Marketing Software Specialist')
  })
})
