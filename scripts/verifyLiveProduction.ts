async function verifyLive() {
  const prodManifestUrl = 'https://jobradar-dql.pages.dev/data/latest-manifest.json'
  const previewManifestUrl = 'https://226f43f7.jobradar-dql.pages.dev/data/latest-manifest.json'

  console.log('Fetching live manifest from production and preview...')
  const [resProd, resPreview] = await Promise.all([
    fetch(prodManifestUrl),
    fetch(previewManifestUrl),
  ])

  const manifest = await resProd.json()
  const previewManifest = await resPreview.json()

  console.log('\n--- LIVE PRODUCTION MANIFEST ---')
  console.log('Production URL:', prodManifestUrl)
  console.log('Scan ID:', manifest.scanId)
  console.log('Total Records:', manifest.totalRecords)
  console.log('Active Verified:', manifest.activeVerifiedCount)
  console.log('Confirmed Closed:', manifest.confirmedClosedCount)
  console.log('Target Feed Count:', manifest.eligibilityAccounting.targetEligibleFeedCount)
  console.log('  Confirmed Fresher / New-Grad:', manifest.eligibilityAccounting.confirmedFresherNewGrad)
  console.log('  Confirmed 0-2 YOE:', manifest.eligibilityAccounting.confirmed0to2Yoe)
  console.log('  Relevant Internships:', manifest.eligibilityAccounting.relevantInternships)
  console.log('  Experience Unspecified:', manifest.eligibilityAccounting.experienceUnspecified)
  console.log('Excluded >2 YOE:', manifest.eligibilityAccounting.excludedOver2Yoe)
  console.log('Manual Review:', manifest.eligibilityAccounting.manualReview)
  console.log('Invariants Verified:', manifest.eligibilityAccounting.invariantsVerified)

  console.log('\n--- PREVIEW DEPLOYMENT ---')
  console.log('Preview Scan ID:', previewManifest.scanId)
  console.log('Preview Target Count:', previewManifest.eligibilityAccounting.targetEligibleFeedCount)
}

verifyLive()
