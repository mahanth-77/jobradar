import * as fs from 'fs'

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
const active = jobs.filter((j: any) => j.verificationStatus === 'Verified' && !j.isSampleData)
const unspecified = active.filter((j: any) => j.fresherCategory === 'experience_not_specified')

console.log(`Total active unspecified: ${unspecified.length}`)

// 1. By Source
const bySource = new Map<string, number>()
const byEmployer = new Map<string, number>()
let indiaCount = 0

for (const j of unspecified) {
  bySource.set(j.sourceId, (bySource.get(j.sourceId) || 0) + 1)
  byEmployer.set(j.employer, (byEmployer.get(j.employer) || 0) + 1)
  if (j.allowedCountries?.includes('India')) indiaCount++
}

console.log(`\nUnspecified jobs located in India: ${indiaCount}`)

console.log('\nTop 15 Employers with unspecified experience:')
const sortedEmployers = Array.from(byEmployer.entries()).sort((a, b) => b[1] - a[1])
for (const [emp, count] of sortedEmployers.slice(0, 15)) {
  console.log(`- ${emp}: ${count}`)
}

console.log('\nTop 15 Sources with unspecified experience:')
const sortedSources = Array.from(bySource.entries()).sort((a, b) => b[1] - a[1])
for (const [src, count] of sortedSources.slice(0, 15)) {
  console.log(`- ${src}: ${count}`)
}

// 2. Sample titles in India
console.log('\nSample Unspecified Titles in India (first 25):')
const indiaUnspecified = unspecified.filter((j: any) => j.allowedCountries?.includes('India'))
for (const j of indiaUnspecified.slice(0, 25)) {
  console.log(`- [${j.employer}] "${j.title}" (Loc: ${j.location}, URL: ${j.originalSourceUrl})`)
}

// 3. Check for keywords in titles:
const titlePatterns = [
  { name: 'Lead / Principal / Architect / Director / VP / Head', regex: /\b(?:lead|principal|architect|director|vp|head)\b/i },
  { name: 'Senior / Staff / Manager', regex: /\b(?:senior|sr|staff|manager)\b/i },
  { name: 'II / 2 / III / 3 / IV / 4', regex: /\b(?:ii|2|iii|3|iv|4)\b/i },
  { name: 'Graduate / Trainee / Campus / College / Fresher', regex: /\b(?:graduate|trainee|campus|college|fresher|apprentice)\b/i },
  { name: 'Junior / Entry / Associate / I / 1', regex: /\b(?:junior|entry|associate|\b[i1]\b)\b/i },
  { name: 'Intern / Internship', regex: /\b(?:intern|internship)\b/i },
  { name: 'Plain Software Engineer / Developer (No level)', regex: /^(?:software engineer|software development engineer|developer|backend developer|frontend developer|full stack developer|systems engineer)$/i },
]

console.log('\nTitle breakdown among 1,108 unspecified jobs:')
for (const p of titlePatterns) {
  const matches = unspecified.filter((j: any) => p.regex.test(j.title))
  console.log(`- ${p.name}: ${matches.length}`)
}
