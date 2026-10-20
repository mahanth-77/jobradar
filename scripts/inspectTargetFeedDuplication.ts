import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'
import { isTargetEligibleRole, isIndiaEligible } from '../src/services/verification/eligibilityClassifier'

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const targetRows = jobs.filter(j => j.verificationStatus !== 'Closed' && isTargetEligibleRole(j))
console.log('Total target-feed rows:', targetRows.length)

const uniqueTargetIds = new Set(targetRows.map(j => j.id))
console.log('Unique target-feed job IDs:', uniqueTargetIds.size)

const indiaRows = targetRows.filter(j => isIndiaEligible(j))
console.log('Total India-eligible target rows:', indiaRows.length)

const uniqueIndiaIds = new Set(indiaRows.map(j => j.id))
console.log('Unique India-eligible target IDs:', uniqueIndiaIds.size)

// Inspect duplicate India rows
const idMap = new Map<string, JobListing[]>()
for (const j of indiaRows) {
  if (!idMap.has(j.id)) idMap.set(j.id, [])
  idMap.get(j.id)!.push(j)
}

console.log('\nDuplicate India Job IDs:')
for (const [id, list] of idMap.entries()) {
  if (list.length > 1) {
    console.log(`- ${id} (${list.length} rows): ${list[0].employer} — "${list[0].title}"`)
    for (const j of list) {
      console.log(`    Location: "${j.location}"`)
    }
  }
}
