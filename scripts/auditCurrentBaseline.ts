import * as fs from 'fs'

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const inventory = JSON.parse(fs.readFileSync('src/data/canonicalCompanyInventory.json', 'utf8'))

const active = jobs.filter((j: any) => j.verificationStatus === 'Verified' && !j.isSampleData)
const closed = jobs.filter((j: any) => j.verificationStatus === 'Closed' && !j.isSampleData)

let fresher = 0
let yoe0to2 = 0
let intern = 0
let unspecified = 0
let notEligible = 0
let indiaOpen = 0
let worldwideRemote = 0

for (const j of active) {
  if (j.fresherCategory === 'confirmed_fresher_new_grad') fresher++
  else if (j.fresherCategory === 'confirmed_0_to_2_yoe') yoe0to2++
  else if (j.fresherCategory === 'eligible_internship') intern++
  else if (j.fresherCategory === 'experience_not_specified') unspecified++
  else if (j.fresherCategory === 'not_fresher_eligible') notEligible++

  if (j.allowedCountries?.includes('India')) indiaOpen++
  if (j.remoteEligibility === 'open_worldwide') worldwideRemote++
}

const liveCompanies = inventory.filter(
  (c: any) => c.integrationStatus === 'LIVE_API' || c.scanningStatus === 'Automated scanning enabled'
)

console.log('=== VERIFIED CURRENT BASELINE ===')
console.log('Total Listings in Catalogue:', jobs.length)
console.log('Active Verified Technical Jobs:', active.length)
console.log('Closed Jobs in Catalogue:', closed.length)
console.log('Confirmed Fresher / New Grad:', fresher)
console.log('Confirmed 0-2 YOE:', yoe0to2)
console.log('Eligible Internships:', intern)
console.log('Experience Not Specified:', unspecified)
console.log('Not Fresher Eligible (Senior/Mid):', notEligible)
console.log('Active Jobs Open in India:', indiaOpen)
console.log('Worldwide Remote Open to India:', worldwideRemote)
console.log('Automated Directory Companies:', liveCompanies.length, 'of', inventory.length)
