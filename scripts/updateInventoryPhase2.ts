import * as fs from 'node:fs'
import * as path from 'node:path'

interface GapCompanyItem {
  canonicalName: string
  careersUrl: string
  atsProvider: string
  detectedAts: string
  hasPublicEndpoint: boolean
  canReuseConnector: boolean
  recommendedAction: string
  technicalReason: string
}

const verifiedWorkdayList = [
  { name: 'NVIDIA', id: 'comp-nvidia', board: 'nvidia:wd5:NVIDIAExternalCareerSite' },
  { name: 'Broadcom', id: 'comp-broadcom', board: 'broadcom:wd1:External_Career' },
  { name: 'Adobe', id: 'comp-adobe', board: 'adobe:wd5:external_experienced' },
  { name: 'Workday', id: 'comp-workday', board: 'workday:wd5:Workday' },
  { name: 'PayPal', id: 'comp-paypal', board: 'paypal:wd1:jobs' },
  { name: 'Target', id: 'comp-target', board: 'target:wd5:targetcareers' },
  { name: 'Red Hat', id: 'comp-red-hat', board: 'redhat:wd5:jobs' },
  { name: 'CrowdStrike', id: 'comp-crowdstrike', board: 'crowdstrike:wd5:crowdstrikecareers' },
  { name: 'Cadence Design Systems', id: 'comp-cadence-design-systems', board: 'cadence:wd1:External_Careers' },
  { name: 'Mastercard', id: 'comp-mastercard', board: 'mastercard:wd1:CorporateCareers' },
  { name: 'Salesforce', id: 'comp-salesforce', board: 'salesforce:wd12:External_Career_Site' },
  { name: 'HP Inc.', id: 'comp-hp-inc-', board: 'hp:wd5:ExternalCareerSite' },
  { name: 'Cisco', id: 'comp-cisco', board: 'cisco:wd5:Cisco_Careers' },
  { name: 'eBay', id: 'comp-ebay', board: 'ebay:wd5:apply' },
  { name: 'Micron Technology', id: 'comp-micron-technology', board: 'micron:wd1:External' }
]

const blockedBigTech = new Set([
  'Google', 'Microsoft', 'Amazon', 'Apple', 'Meta', 'Netflix', 'Twitter', 'Uber', 'LinkedIn',
  'Tata Consultancy Services (TCS)', 'Infosys', 'Wipro', 'HCL Technologies', 'Tech Mahindra',
  'Cognizant', 'LTIMindtree', 'Accenture', 'Capgemini'
])

const endpointUnavailableSlugs = new Set([
  'Qualcomm', 'F5', 'Applied Materials', 'Synopsys', 'Zepto', 'Postman', 'BrowserStack',
  'Razorpay', 'Unity', 'CleverTap'
])

function run() {
  const invPath = path.resolve('src', 'data', 'canonicalCompanyInventory.json')
  const inventory = JSON.parse(fs.readFileSync(invPath, 'utf8')) as any[]

  const gapPath = path.resolve('scripts', 'gapAuditResults.json')
  const gapData = JSON.parse(fs.readFileSync(gapPath, 'utf8')) as GapCompanyItem[]
  const gapMap = new Map<string, GapCompanyItem>()
  for (const g of gapData) {
    gapMap.set(g.canonicalName.toLowerCase().trim(), g)
  }

  const workdayNameMap = new Map(verifiedWorkdayList.map(w => [w.name.toLowerCase().trim(), w]))
  const workdayIdMap = new Map(verifiedWorkdayList.map(w => [w.id, w]))

  let automatedCount = 0
  let careersLinkCount = 0
  let blockedCount = 0
  let unavailableCount = 0
  let needsVerificationCount = 0

  const updated = inventory.map(comp => {
    const norm = comp.canonicalName.toLowerCase().trim()
    const wd = workdayNameMap.get(norm) || workdayIdMap.get(comp.id)

    // 1. Newly automated Workday companies
    if (wd) {
      automatedCount++
      return {
        ...comp,
        scanningStatus: 'Automated scanning enabled',
        integrationStatus: 'AUTOMATED_SUCCESS',
        atsProvider: 'workday',
        boardIdentifier: wd.board,
        verificationEvidence: `${comp.verificationEvidence} Automated scanning enabled via public Workday CXS client API.`,
        missingReason: undefined,
      }
    }

    // 2. Previously automated companies
    if (comp.scanningStatus === 'Automated scanning enabled') {
      automatedCount++
      return {
        ...comp,
        integrationStatus: 'AUTOMATED_SUCCESS',
      }
    }

    // 3. Needs verification check
    if (comp.careersVerificationStatus === 'Needs verification') {
      needsVerificationCount++
      return {
        ...comp,
        integrationStatus: 'NEEDS_VERIFICATION',
        missingReason: comp.missingReason || 'Official careers page undergoing verification.',
      }
    }

    // 4. Endpoint unavailable (legacy slugs returning 404/422/500)
    if (endpointUnavailableSlugs.has(comp.canonicalName)) {
      unavailableCount++
      return {
        ...comp,
        integrationStatus: 'ENDPOINT_UNAVAILABLE',
        missingReason: comp.missingReason || 'Public ATS endpoint returned HTTP 404/422/500.',
      }
    }

    // 5. Blocked / Restricted (SAP, Oracle Cloud, Big Tech WAF/CAPTCHA)
    const gapInfo = gapMap.get(norm)
    const isSapOrOracle = gapInfo && (gapInfo.detectedAts === 'sap_successfactors' || gapInfo.detectedAts === 'oracle_cloud')
    if (blockedBigTech.has(comp.canonicalName) || isSapOrOracle) {
      blockedCount++
      return {
        ...comp,
        integrationStatus: 'BLOCKED_OR_RESTRICTED',
        missingReason: comp.missingReason || (isSapOrOracle ? 'Enterprise ATS requires SAML/CSRF session authentication.' : 'Proprietary portal with anti-bot/CAPTCHA protection.'),
      }
    }

    // 6. Careers Link Only (Verified direct applicant portal)
    careersLinkCount++
    return {
      ...comp,
      integrationStatus: 'CAREERS_LINK_ONLY',
      missingReason: comp.missingReason || (gapInfo?.technicalReason) || 'Proprietary career portal with direct applicant routing.',
    }
  })

  fs.writeFileSync(invPath, JSON.stringify(updated, null, 2), 'utf8')
  const pubPath = path.resolve('public', 'data', 'canonicalCompanyInventory.json')
  if (fs.existsSync(path.dirname(pubPath))) {
    fs.writeFileSync(pubPath, JSON.stringify(updated, null, 2), 'utf8')
  }

  console.log(`Inventory updated: ${updated.length} companies total.`)
  console.log(`- AUTOMATED_SUCCESS: ${automatedCount}`)
  console.log(`- CAREERS_LINK_ONLY: ${careersLinkCount}`)
  console.log(`- BLOCKED_OR_RESTRICTED: ${blockedCount}`)
  console.log(`- ENDPOINT_UNAVAILABLE: ${unavailableCount}`)
  console.log(`- NEEDS_VERIFICATION: ${needsVerificationCount}`)
}

run()
