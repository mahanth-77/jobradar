import * as fs from 'node:fs'
import * as path from 'node:path'

async function verifyDeployedFeed() {
  console.log('=== VERIFYING DEPLOYED CLOUDFLARE FEED VS LOCAL FEED ===\n')

  const localPath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
  const localRaw = fs.readFileSync(localPath, 'utf-8')
  const localJobs = JSON.parse(localRaw) as any[]
  console.log(`Local latest-jobs.json count: ${localJobs.length}`)

  const deployedUrl = 'https://jobradar-dql.pages.dev/data/latest-jobs.json'
  console.log(`Fetching deployed feed from: ${deployedUrl}`)
  const res = await fetch(deployedUrl)
  if (!res.ok) {
    console.error(`Failed to fetch deployed feed: HTTP ${res.status}`)
    return
  }

  const deployedJobs: any[] = await res.json()
  console.log(`Deployed feed count: ${deployedJobs.length}`)

  // Check sample jobs in deployed feed
  const deployedSample = deployedJobs.filter(j => j.isSampleData === true)
  console.log(`Deployed sample/demo jobs: ${deployedSample.length}`)

  // Check duplicates in deployed feed
  const deployedIds = new Set<string>()
  let deployedDuplicates = 0
  for (const j of deployedJobs) {
    if (deployedIds.has(j.id)) deployedDuplicates++
    deployedIds.add(j.id)
  }
  console.log(`Deployed duplicates: ${deployedDuplicates}`)

  // Check employers in deployed feed
  const deployedEmployers = new Set(deployedJobs.map(j => j.employer))
  console.log(`Deployed unique employers: ${deployedEmployers.size}`)

  // Check matching IDs
  const localIdSet = new Set(localJobs.map(j => j.id))
  let matchingCount = 0
  for (const j of deployedJobs) {
    if (localIdSet.has(j.id)) matchingCount++
  }
  console.log(`Matching records between local and deployed: ${matchingCount} / ${deployedJobs.length}`)

  // Check digest deployed
  const digestRes = await fetch('https://jobradar-dql.pages.dev/data/latest-digest.json')
  console.log(`Deployed digest HTTP status: ${digestRes.status}`)
  if (digestRes.ok) {
    const digestData: any = await digestRes.json()
    console.log(`Deployed digest scanId: ${digestData.scanId}`)
    console.log(`Deployed digest activeVerifiedListings: ${digestData.summary?.activeVerifiedListings}`)
  }
}

verifyDeployedFeed()
