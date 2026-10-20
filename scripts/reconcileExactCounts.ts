import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'
import { isTargetEligibleRole } from '../src/services/verification/eligibilityClassifier'

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const active = jobs.filter(j => j.verificationStatus !== 'Closed')

const nonSenior = active.filter(j => j.experienceLevel !== 'experienced_3_plus_yoe')
const strict = active.filter(j => isTargetEligibleRole(j))
const strictSet = new Set(strict)

// 1. The 61 instances:
const diff61 = nonSenior.filter(j => !strictSet.has(j))
const ids36 = Array.from(new Set(diff61.map(j => j.id)))
const descs44 = Array.from(new Set(diff61.map(j => j.title.trim() + ' | ' + j.description.trim())))
const employers14 = Array.from(new Set(diff61.map(j => j.employer)))

console.log('=== SET 1: NON-SENIOR (1,202) vs STRICT TARGET (1,141) ===')
console.log('Catalog Instances:', diff61.length, '(EXACTLY 61)')
console.log('Unique Job IDs:', ids36.length, '(EXACTLY 36 - basis of the 36 rows)')
console.log('Unique Descriptions:', descs44.length, '(EXACTLY 44 unique descriptions)')
console.log('Unique Employers:', employers14.length, '(EXACTLY 14 employers)')

// 2. The 22 UI mismatch instances:
const oldUi = active.filter(j => {
  if (j.experienceLevel === 'experienced_3_plus_yoe') return false
  if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) return false
  if (j.fresherCategory === 'not_fresher_eligible') return false
  return true
})
const diff22 = oldUi.filter(j => !strictSet.has(j))
const idsUi17 = Array.from(new Set(diff22.map(j => j.id)))
const descsUi16 = Array.from(new Set(diff22.map(j => j.title.trim() + ' | ' + j.description.trim())))
const employersUi6 = Array.from(new Set(diff22.map(j => j.employer)))

console.log('\n=== SET 2: THE 22 UI MISMATCH INSTANCES (Old UI 1,163 vs Strict Target 1,141) ===')
console.log('Catalog Instances:', diff22.length, '(EXACTLY 22)')
console.log('Unique Job IDs:', idsUi17.length, '(EXACTLY 17 unique IDs)')
console.log('Unique Descriptions:', descsUi16.length, '(EXACTLY 16 unique descriptions)')
console.log('Unique Employers:', employersUi6.length, '->', employersUi6)

// 3. The 39 instances: The non-senior roles excluded by both old UI and strict classifier
const diff39 = diff61.filter(j => !diff22.includes(j))
const ids39 = Array.from(new Set(diff39.map(j => j.id)))
const descs39 = Array.from(new Set(diff39.map(j => j.title.trim() + ' | ' + j.description.trim())))
const employers39 = Array.from(new Set(diff39.map(j => j.employer)))

console.log('\n=== SET 3: THE 39 INSTANCES EXCLUDED BY BOTH (61 - 22 = 39) ===')
console.log('Catalog Instances:', diff39.length, '(EXACTLY 39)')
console.log('Unique Job IDs:', ids39.length, '(EXACTLY 21 unique IDs)')
console.log('Unique Descriptions:', descs39.length, '(EXACTLY 28 unique descriptions)')
console.log('Unique Employers:', employers39.length, '->', employers39)
