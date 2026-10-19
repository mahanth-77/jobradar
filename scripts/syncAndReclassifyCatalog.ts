import * as fs from 'fs'
import * as path from 'path'
import type { JobListing } from '../src/types/job'
import {
  EMPLOYER_SOURCE_REGISTRY,
  createConnectorForSource,
} from '../src/services/registry/sourceRegistry'
import { evaluateCandidateEligibility } from '../src/services/verification/eligibilityClassifier'
import { isSoftwareEngineeringRole } from '../src/services/verification/roleClassifier'
import { generateDailyDigest, formatDigestAsMarkdown } from '../src/services/digest/digestGenerator'

interface Metrics {
  totalJobs: number
  activeJobs: number
  closedJobs: number
  confirmedFresher: number
  confirmed0to2Yoe: number
  eligibleInternships: number
  experienceNotSpecified: number
  notFresherEligible: number
  indiaOpenJobs: number
  worldwideRemoteJobs: number
  automatedDirectoryEmployers: number
}

function computeMetrics(jobs: JobListing[], directoryInventory: any[]): Metrics {
  const active = jobs.filter(j => j.verificationStatus === 'Verified' && !j.isSampleData)
  const closed = jobs.filter(j => j.verificationStatus === 'Closed' && !j.isSampleData)

  let confirmedFresher = 0
  let confirmed0to2Yoe = 0
  let eligibleInternships = 0
  let experienceNotSpecified = 0
  let notFresherEligible = 0
  let indiaOpenJobs = 0
  let worldwideRemoteJobs = 0

  for (const j of active) {
    if (j.fresherCategory === 'confirmed_fresher_new_grad') confirmedFresher++
    else if (j.fresherCategory === 'confirmed_0_to_2_yoe') confirmed0to2Yoe++
    else if (j.fresherCategory === 'eligible_internship') eligibleInternships++
    else if (j.fresherCategory === 'experience_not_specified') experienceNotSpecified++
    else if (j.fresherCategory === 'not_fresher_eligible') notFresherEligible++

    if (j.allowedCountries?.includes('India')) indiaOpenJobs++
    if (j.remoteEligibility === 'open_worldwide') worldwideRemoteJobs++
  }

  const automatedDirectoryEmployers = directoryInventory.filter(
    (c: any) => c.scanningStatus === 'Automated scanning enabled' || c.integrationStatus === 'LIVE_API'
  ).length

  return {
    totalJobs: jobs.filter(j => !j.isSampleData).length,
    activeJobs: active.length,
    closedJobs: closed.length,
    confirmedFresher,
    confirmed0to2Yoe,
    eligibleInternships,
    experienceNotSpecified,
    notFresherEligible,
    indiaOpenJobs,
    worldwideRemoteJobs,
    automatedDirectoryEmployers,
  }
}

async function run() {
  const jobsPath = path.resolve('public/data/latest-jobs.json')
  const inventoryPath = path.resolve('src/data/canonicalCompanyInventory.json')

  const directoryInventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'))
  const rawCatalog: JobListing[] = JSON.parse(fs.readFileSync(jobsPath, 'utf8'))

  console.log('=== CALCULATING BEFORE METRICS ===')
  const beforeMetrics = computeMetrics(rawCatalog, directoryInventory)
  console.log(beforeMetrics)

  // 1. Reclassify all existing listings with the upgraded eligibility and role classifiers
  console.log('\n--- Reclassifying full existing catalog ---')
  let reclassifiedCount = 0
  for (const job of rawCatalog) {
    const roleRes = isSoftwareEngineeringRole(job.title, '', job.description || '')
    if (roleRes.isSoftwareEngineering && roleRes.category !== 'non_technical' && job.category !== roleRes.category) {
      if (roleRes.category === 'java_backend' || roleRes.category === 'backend_developer') {
        job.category = roleRes.category
      }
    }

    const evalRes = evaluateCandidateEligibility(job.title, job.description || '')
    // If not a software engineering role, it cannot be in eligible_internship or fresher categories
    if (!roleRes.isSoftwareEngineering && (evalRes.fresherCategory === 'eligible_internship' || evalRes.fresherCategory === 'confirmed_fresher_new_grad' || evalRes.fresherCategory === 'confirmed_0_to_2_yoe')) {
      job.fresherCategory = 'not_fresher_eligible'
      job.experienceLevel = 'experience_not_specified'
      job.experienceLabel = 'Non-Technical Role'
      job.eligibility = {
        summary: roleRes.reason,
        sourceQuote: `Title designates non-software role: "${job.title}".`,
        accepts2026Grads: false,
        acceptsFreshers: false,
      }
      reclassifiedCount++
    } else if (job.fresherCategory !== evalRes.fresherCategory) {
      job.fresherCategory = evalRes.fresherCategory
      job.experienceLevel = evalRes.level
      job.experienceLabel = evalRes.label
      job.isExperienceUnspecified = evalRes.isUnspecified
      job.eligibility = {
        summary: evalRes.summary,
        sourceQuote: evalRes.sourceQuote,
        accepts2026Grads: evalRes.accepts2026,
        acceptsFreshers: evalRes.acceptsFreshers,
        maxExperienceYearsRequired: evalRes.maxExperienceYears,
      }
      reclassifiedCount++
    }
  }
  console.log(`Reclassified ${reclassifiedCount} existing listings.`)

  // 2. Sync newly added connectors
  const targetSourceIds: string[] = []

  console.log(`\n--- Ingesting newly connected sources (${targetSourceIds.length}) ---`)
  const newDefinitions = EMPLOYER_SOURCE_REGISTRY.filter(d => targetSourceIds.includes(d.id))

  const existingJobMap = new Map<string, JobListing>()
  for (const j of rawCatalog) {
    existingJobMap.set(j.id, j)
  }

  let newlyDiscoveredCount = 0

  for (const def of newDefinitions) {
    try {
      console.log(`Scanning ${def.companyName} (${def.platform}:${def.boardToken})...`)
      const connector = createConnectorForSource(def)
      const scanRes = await connector.fetchListings()
      console.log(`  -> Items: ${scanRes.itemsProcessed}, Technical: ${scanRes.validListings.length}, Errors: ${scanRes.errors.length}`)

      for (const valid of scanRes.validListings) {
        if (!valid.id) continue
        if (!existingJobMap.has(valid.id)) {
          existingJobMap.set(valid.id, valid as JobListing)
          newlyDiscoveredCount++
        } else {
          // Update existing
          const existing = existingJobMap.get(valid.id)!
          Object.assign(existing, valid)
        }
      }
    } catch (err) {
      console.error(`Error scanning ${def.companyName}:`, err)
    }
  }

  const updatedCatalog = Array.from(existingJobMap.values())
  console.log(`\nNewly discovered jobs added: ${newlyDiscoveredCount}`)
  console.log(`Updated catalog length: ${updatedCatalog.length}`)

  // 3. Compact descriptions
  const compactedCatalog = updatedCatalog.map(job => ({
    ...job,
    description: job.description.length > 360 ? job.description.slice(0, 360).trim() + '...' : job.description,
  }))

  // 4. Save updated catalog
  fs.writeFileSync(jobsPath, JSON.stringify(compactedCatalog), 'utf8')
  console.log(`Saved updated catalog to ${jobsPath}`)

  // 5. Generate and save daily digest
  const scanId = `scan-${new Date().toISOString().replace(/[:.]/g, '-')}`
  const digest = generateDailyDigest(
    compactedCatalog,
    rawCatalog,
    {
      timestamp: new Date().toISOString(),
      totalSourcesChecked: targetSourceIds.length,
      totalItemsFetched: newlyDiscoveredCount,
      validJobsIngested: newlyDiscoveredCount,
      newJobsAdded: newlyDiscoveredCount,
      existingJobsUpdated: 0,
      jobsMarkedClosed: 0,
      errors: [],
      outcome: 'success',
      scans: [],
    },
    scanId
  )
  fs.writeFileSync('public/data/latest-digest.json', JSON.stringify(digest, null, 2), 'utf8')
  fs.writeFileSync('public/data/latest-digest.md', formatDigestAsMarkdown(digest), 'utf8')
  console.log('Saved updated digest.')

  // 6. Calculate After Metrics
  console.log('\n=== CALCULATING AFTER METRICS ===')
  const afterMetrics = computeMetrics(compactedCatalog, directoryInventory)
  console.log(afterMetrics)

  // Write comparison JSON
  fs.writeFileSync(
    'scripts/pipeline_before_after_report.json',
    JSON.stringify({ before: beforeMetrics, after: afterMetrics }, null, 2),
    'utf8'
  )
}

run().catch(console.error)
