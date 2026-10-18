import * as fs from 'node:fs'
import * as path from 'node:path'

const filePath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
const raw = fs.readFileSync(filePath, 'utf-8')
const jobs = JSON.parse(raw) as any[]

let cleaned = 0
for (const j of jobs) {
  const cleanEmp = j.employer.replace(/ \((GREENHOUSE|LEVER|ASHBY)\)/i, '').trim()
  if (cleanEmp !== j.employer) {
    j.employer = cleanEmp
    cleaned++
  }
}
if (cleaned > 0) {
  fs.writeFileSync(filePath, JSON.stringify(jobs, null, 2), 'utf-8')
}

console.log('--- CATALOG AUDIT REPORT ---')
console.log('Total catalog jobs:', jobs.length)
const openJobs = jobs.filter(j => j.verificationStatus === 'Verified')
const closedJobs = jobs.filter(j => j.verificationStatus === 'Closed')
console.log('Currently Open (Verified):', openJobs.length)
console.log('Historical Closed:', closedJobs.length)

const sampleJobs = jobs.filter(j => j.isSampleData === true)
console.log('Sample/Mock jobs:', sampleJobs.length)

const ids = new Set<string>()
let duplicates = 0
for (const j of jobs) {
  if (ids.has(j.id)) duplicates++
  ids.add(j.id)
}
console.log('Duplicates after deduplication:', duplicates)

const employers = new Map<string, number>()
for (const j of jobs) {
  employers.set(j.employer, (employers.get(j.employer) || 0) + 1)
}
console.log('Unique employers represented:', employers.size)

const indiaRoles = jobs.filter(j =>
  j.allowedCountries?.includes('India') ||
  j.remoteEligibility === 'open_worldwide' ||
  j.remoteEligibility === 'india_only' ||
  j.location?.toLowerCase().includes('india') ||
  j.location?.toLowerCase().includes('bengaluru') ||
  j.location?.toLowerCase().includes('bangalore') ||
  j.location?.toLowerCase().includes('hyderabad')
)
console.log('India-eligible & Worldwide Remote roles:', indiaRoles.length)

const fresherRoles = jobs.filter(j =>
  j.experienceLevel === '2026_graduate' ||
  j.experienceLevel === 'fresher_0_yoe' ||
  j.eligibility?.accepts2026Grads ||
  j.eligibility?.acceptsFreshers
)
console.log('2026 Grad & Fresher-eligible roles:', fresherRoles.length)

const backendRoles = jobs.filter(j =>
  j.category === 'backend_developer' ||
  j.category === 'java_backend' ||
  j.title.toLowerCase().includes('backend') ||
  j.title.toLowerCase().includes('java')
)
console.log('Backend & Java developer roles:', backendRoles.length)

console.log('\nTop 15 Employers by Listing Volume:')
const sortedEmployers = Array.from(employers.entries()).sort((a, b) => b[1] - a[1]).slice(0, 15)
for (const [name, count] of sortedEmployers) {
  console.log(`- ${name}: ${count} jobs`)
}
