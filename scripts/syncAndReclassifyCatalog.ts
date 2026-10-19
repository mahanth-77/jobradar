import * as fs from 'node:fs'
import * as path from 'node:path'
import { discoveryEngine } from '../src/services/connectors/discoveryEngine'
import { jobRepository } from '../src/services/storage/jobRepository'
import { generateDailyDigest, formatDigestAsMarkdown } from '../src/services/digest/digestGenerator'
import { evaluateCandidateEligibility } from '../src/services/verification/eligibilityClassifier'
import type { JobListing } from '../src/types/job'

async function run() {
  console.log('=== Step 1: Loading previous catalog ===')
  const targetDir = path.resolve(process.cwd(), 'public', 'data')
  const jobsJsonPath = path.join(targetDir, 'latest-jobs.json')
  let previousCatalog: JobListing[] = []

  if (fs.existsSync(jobsJsonPath)) {
    const raw = fs.readFileSync(jobsJsonPath, 'utf-8')
    previousCatalog = JSON.parse(raw)
    console.log(`Loaded ${previousCatalog.length} jobs from ${jobsJsonPath}`)
  }

  // Pre-seed repository with previous catalog
  if (previousCatalog.length > 0) {
    await jobRepository.loadRemoteCatalog(previousCatalog)
  }

  console.log('\n=== Step 2: Executing multi-source discovery sync ===')
  console.log(`Registered sources count: ${discoveryEngine.getRegisteredSourceIds().length}`)
  const syncReport = await discoveryEngine.runSync({ isManual: false })
  console.log('Sync Outcome:', syncReport.outcome)
  console.log(`Total Fetched: ${syncReport.totalItemsFetched}, Valid SWE: ${syncReport.validJobsIngested}`)
  console.log(`New Added: ${syncReport.newJobsAdded}, Updated: ${syncReport.existingJobsUpdated}, Closed: ${syncReport.jobsMarkedClosed}`)

  console.log('\n=== Step 3: Reclassifying entire catalog with upgraded eligibility engine ===')
  const allRepoJobs = await jobRepository.getJobs()
  const reclassified: JobListing[] = []

  let confirmedFresher = 0
  let confirmed0to2 = 0
  let eligibleInternships = 0
  let unspecifiedExp = 0
  let notFresher = 0
  let openInIndia = 0
  let worldwideRemote = 0

  for (const job of allRepoJobs) {
    if (job.isSampleData) continue

    const evalResult = evaluateCandidateEligibility(job.title, job.description)
    const updatedJob: JobListing = {
      ...job,
      experienceLevel: evalResult.level,
      experienceLabel: evalResult.label,
      isExperienceUnspecified: evalResult.isUnspecified,
      fresherCategory: evalResult.fresherCategory,
      eligibility: {
        summary: evalResult.summary,
        sourceQuote: evalResult.sourceQuote,
        accepts2026Grads: evalResult.accepts2026,
        acceptsFreshers: evalResult.acceptsFreshers,
        maxExperienceYearsRequired: evalResult.maxExperienceYears,
      },
      employmentType:
        evalResult.fresherCategory === 'eligible_internship'
          ? 'internship'
          : evalResult.accepts2026 && evalResult.maxExperienceYears === 0
          ? 'graduate_program'
          : job.employmentType,
    }

    if (updatedJob.verificationStatus !== 'Closed') {
      if (evalResult.fresherCategory === 'confirmed_fresher_new_grad') confirmedFresher++
      else if (evalResult.fresherCategory === 'confirmed_0_to_2_yoe') confirmed0to2++
      else if (evalResult.fresherCategory === 'eligible_internship') eligibleInternships++
      else if (evalResult.fresherCategory === 'experience_not_specified') unspecifiedExp++
      else if (evalResult.fresherCategory === 'not_fresher_eligible') notFresher++

      const locLower = (updatedJob.location || '').toLowerCase()
      const isIndia =
        updatedJob.allowedCountries.includes('India') ||
        updatedJob.remoteEligibility === 'india_only' ||
        /\b(?:india|bangalore|bengaluru|hyderabad|pune|gurgaon|gurugram|noida|chennai|mumbai|delhi|mohali|chandigarh|ahmedabad|kochi)\b/i.test(locLower)

      if (isIndia) openInIndia++
      if (updatedJob.remoteEligibility === 'open_worldwide') worldwideRemote++
    }

    reclassified.push(updatedJob)
  }

  console.log(`\n=== Reclassification Results (Active Postings: ${reclassified.filter(j => j.verificationStatus !== 'Closed').length}) ===`)
  console.log(`- 1. Confirmed Fresher / New Grad: ${confirmedFresher}`)
  console.log(`- 2. Confirmed 0-2 YOE: ${confirmed0to2}`)
  console.log(`- 3. Eligible Internships: ${eligibleInternships}`)
  console.log(`- 4. Experience Not Specified (Needs Review): ${unspecifiedExp}`)
  console.log(`- 5. Not Fresher Eligible: ${notFresher}`)
  console.log(`- Total Sum (Categories 1-5): ${confirmedFresher + confirmed0to2 + eligibleInternships + unspecifiedExp + notFresher}`)
  console.log(`- Jobs Explicitly Open in India: ${openInIndia}`)
  console.log(`- Worldwide Remote Open to India: ${worldwideRemote}`)

  // Save updated catalog to disk
  const compactedCatalog = reclassified.map(job => ({
    ...job,
    description: job.description.length > 360 ? job.description.slice(0, 360).trim() + '...' : job.description,
  }))

  fs.writeFileSync(jobsJsonPath, JSON.stringify(compactedCatalog), 'utf-8')
  console.log(`Saved ${compactedCatalog.length} jobs to ${jobsJsonPath}`)

  const digest = generateDailyDigest(reclassified, previousCatalog, syncReport, `scan-${Date.now()}`)
  const digestJsonPath = path.join(targetDir, 'latest-digest.json')
  const digestMdPath = path.join(targetDir, 'latest-digest.md')
  fs.writeFileSync(digestJsonPath, JSON.stringify(digest, null, 2), 'utf-8')
  fs.writeFileSync(digestMdPath, formatDigestAsMarkdown(digest), 'utf-8')
  console.log('Saved digest artifacts.')
}

run().catch(err => {
  console.error('Execution error:', err)
  process.exit(1)
})
