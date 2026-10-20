import * as fs from 'node:fs'
import type { JobListing } from '../src/types/job'
import { isTargetEligibleRole } from '../src/services/verification/eligibilityClassifier'

async function verifyProduction() {
  const manifestUrl = 'https://jobradar-dql.pages.dev/data/latest-manifest.json'
  const jobsUrl = 'https://jobradar-dql.pages.dev/data/latest-jobs.json'

  console.log(`=== LIVE PRODUCTION HTTP VERIFICATION ===`)
  console.log(`Fetching manifest from: ${manifestUrl}`)
  const manifestStart = Date.now()
  const manifestRes = await fetch(manifestUrl)
  const manifestLatency = Date.now() - manifestStart

  console.log(`HTTP Status: ${manifestRes.status} ${manifestRes.statusText}`)
  console.log(`Content-Type: ${manifestRes.headers.get('content-type')}`)
  console.log(`Latency: ${manifestLatency}ms`)

  const liveManifest = await manifestRes.json()
  console.log(`\nLive Manifest Details:`)
  console.log(`Scan ID: ${liveManifest.scanId}`)
  console.log(`Total Records: ${liveManifest.totalRecords}`)
  console.log(`Active Verified: ${liveManifest.activeVerifiedCount}`)
  console.log(`Confirmed Closed: ${liveManifest.confirmedClosedCount}`)
  console.log(`Target Eligible Count: ${liveManifest.eligibilityAccounting.targetEligibleFeedCount}`)
  console.log(`  Confirmed Fresher / New-Grad: ${liveManifest.eligibilityAccounting.confirmedFresherNewGrad}`)
  console.log(`  Confirmed 0-2 YOE: ${liveManifest.eligibilityAccounting.confirmed0to2Yoe}`)
  console.log(`  Relevant Internships: ${liveManifest.eligibilityAccounting.relevantInternships}`)
  console.log(`  Experience Unspecified: ${liveManifest.eligibilityAccounting.experienceUnspecified}`)
  console.log(`Excluded >2 YOE: ${liveManifest.eligibilityAccounting.excludedOver2Yoe}`)
  console.log(`Manual Review: ${liveManifest.eligibilityAccounting.manualReview}`)
  console.log(`Invariants Verified: ${liveManifest.eligibilityAccounting.invariantsVerified}`)

  // Compare against local manifest
  const localManifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf8'))
  const manifestMatch =
    liveManifest.scanId === localManifest.scanId &&
    liveManifest.totalRecords === localManifest.totalRecords &&
    liveManifest.activeVerifiedCount === localManifest.activeVerifiedCount &&
    liveManifest.eligibilityAccounting.targetEligibleFeedCount === localManifest.eligibilityAccounting.targetEligibleFeedCount

  console.log(`\nDoes live manifest match local audited manifest? ${manifestMatch}`)

  // Fetch jobs payload
  console.log(`\nFetching jobs catalog from: ${jobsUrl}`)
  const jobsStart = Date.now()
  const jobsRes = await fetch(jobsUrl)
  const jobsLatency = Date.now() - jobsStart

  console.log(`HTTP Status: ${jobsRes.status} ${jobsRes.statusText}`)
  console.log(`Content-Type: ${jobsRes.headers.get('content-type')}`)
  console.log(`Content-Length: ${jobsRes.headers.get('content-length')} bytes`)
  console.log(`Latency: ${jobsLatency}ms`)

  const liveJobs: JobListing[] = await jobsRes.json()
  console.log(`Parsed Live Jobs Array Length: ${liveJobs.length}`)

  // Verify target roles in live jobs
  const liveActive = liveJobs.filter(j => j.verificationStatus !== 'Closed')
  const liveTarget = liveActive.filter(j => isTargetEligibleRole(j))
  console.log(`Live Active Jobs: ${liveActive.length}`)
  console.log(`Live Target-Feed Roles (evaluated via shared contract): ${liveTarget.length}`)

  const targetCountMatch = liveTarget.length === liveManifest.eligibilityAccounting.targetEligibleFeedCount
  console.log(`Does live target-feed match live manifest count? ${targetCountMatch}`)
}

verifyProduction()
