import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'
import { isTargetEligibleRole } from '../src/services/verification/eligibilityClassifier'

function auditFreshnessAndUrls() {
  const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
  const active = jobs.filter(j => j.verificationStatus !== 'Closed')
  const target = active.filter(j => isTargetEligibleRole(j))

  console.log(`=== AUDITING POSTING FRESHNESS & APPLICATION URLS (${target.length} target roles) ===`)

  // 1. Posting Age Distribution
  const now = new Date('2026-10-20T20:00:00.000Z')
  let ageLess7Days = 0
  let age7to30Days = 0
  let age30to60Days = 0
  let ageOver60Days = 0
  let ageUnknown = 0

  for (const j of target) {
    if (!j.firstDiscoveredAt) {
      ageUnknown++
      continue
    }
    const discDate = new Date(j.firstDiscoveredAt)
    const diffDays = (now.getTime() - discDate.getTime()) / (1000 * 60 * 60 * 24)
    if (diffDays <= 7) ageLess7Days++
    else if (diffDays <= 30) age7to30Days++
    else if (diffDays <= 60) age30to60Days++
    else ageOver60Days++
  }

  console.log(`\n1. Posting Age Distribution (since first discovered):`)
  console.log(`  < 7 days old: ${ageLess7Days} (${((ageLess7Days / target.length) * 100).toFixed(1)}%)`)
  console.log(`  7–30 days old: ${age7to30Days} (${((age7to30Days / target.length) * 100).toFixed(1)}%)`)
  console.log(`  30–60 days old: ${age30to60Days} (${((age30to60Days / target.length) * 100).toFixed(1)}%)`)
  console.log(`  > 60 days old: ${ageOver60Days} (${((ageOver60Days / target.length) * 100).toFixed(1)}%)`)
  console.log(`  Unknown discovery date: ${ageUnknown}`)

  // 2. Verification Timestamp
  let verifiedRecent24h = 0
  let verifiedOlder = 0
  for (const j of target) {
    if (!j.lastCheckedAt) {
      verifiedOlder++
      continue
    }
    const checkDate = new Date(j.lastCheckedAt)
    const diffHours = (now.getTime() - checkDate.getTime()) / (1000 * 60 * 60)
    if (diffHours <= 24) verifiedRecent24h++
    else verifiedOlder++
  }
  console.log(`\n2. Verification Freshness:`)
  console.log(`  Verified within last 24h: ${verifiedRecent24h} (${((verifiedRecent24h / target.length) * 100).toFixed(1)}%)`)
  console.log(`  Verified older than 24h: ${verifiedOlder}`)

  // 3. Destination Types
  const destCounts: Record<string, number> = {}
  for (const j of target) {
    const dest = j.destinationType || 'unknown'
    destCounts[dest] = (destCounts[dest] || 0) + 1
  }
  console.log(`\n3. Application URL Destination Types:`)
  for (const [dest, count] of Object.entries(destCounts)) {
    console.log(`  ${dest}: ${count} (${((count / target.length) * 100).toFixed(1)}%)`)
  }

  // 4. Duplicate Requisitions / Multi-location instances
  const idMap: Record<string, JobListing[]> = {}
  const titleEmployerMap: Record<string, JobListing[]> = {}

  for (const j of target) {
    idMap[j.id] = idMap[j.id] || []
    idMap[j.id].push(j)

    const key = `${j.employer}:::${j.title.trim().toLowerCase()}`
    titleEmployerMap[key] = titleEmployerMap[key] || []
    titleEmployerMap[key].push(j)
  }

  const multiInstanceIds = Object.entries(idMap).filter(([_, list]) => list.length > 1)
  const multiLocTitles = Object.entries(titleEmployerMap).filter(([_, list]) => list.length > 1)

  console.log(`\n4. Duplicate Requisitions & Multi-Location Distribution:`)
  console.log(`  Distinct Job IDs in target feed: ${Object.keys(idMap).length}`)
  console.log(`  Job IDs with multiple location entries in catalog: ${multiInstanceIds.length}`)
  console.log(`  Total extra multi-instance records from shared IDs: ${multiInstanceIds.reduce((sum, [_, l]) => sum + l.length - 1, 0)}`)
  console.log(`  Distinct Employer + Title combinations: ${Object.keys(titleEmployerMap).length}`)
  console.log(`  Titles posted across multiple locations/teams: ${multiLocTitles.length}`)

  // 5. Verification Statuses in target feed
  const statusCounts: Record<string, number> = {}
  for (const j of target) {
    statusCounts[j.verificationStatus] = (statusCounts[j.verificationStatus] || 0) + 1
  }
  console.log(`\n5. Verification Statuses in Target Feed:`)
  for (const [st, c] of Object.entries(statusCounts)) {
    console.log(`  ${st}: ${c}`)
  }
}

auditFreshnessAndUrls()
