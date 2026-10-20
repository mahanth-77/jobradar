import { EMPLOYER_SOURCE_REGISTRY, createConnectorForSource } from '../src/services/registry/sourceRegistry'
import { WorkdayConnector } from '../src/services/connectors/workdayConnector'
import { isSoftwareEngineeringRole } from '../src/services/verification/roleClassifier'
import { evaluateCandidateEligibility } from '../src/services/verification/eligibilityClassifier'

async function validateWorkday15() {
  console.log('=== AUDITING ALL 15 CONFIGURED WORKDAY EMPLOYERS ===\n')

  const workdayDefs = EMPLOYER_SOURCE_REGISTRY.filter(s => s.platform === 'workday')
  console.log(`Found ${workdayDefs.length} Workday definitions in sourceRegistry.ts\n`)

  const results: Array<{
    employer: string
    tenant: string
    host: string
    site: string
    endpoint: string
    status: string
    totalRequisitions: number
    page1Count: number
    page2Count: number
    sampleJobTitle: string
    sampleJobUrl: string
    sampleReqId: string
    nonSWEFiltered: number
    sweRetained: number
  }> = []

  for (const def of workdayDefs) {
    const parts = def.boardToken.split(':')
    const tenant = def.workdayConfig?.tenant || parts[0]
    const host = def.workdayConfig?.host || parts[1] || 'wd5'
    const site = def.workdayConfig?.site || parts[2] || 'External'

    const endpoint = `https://${tenant}.${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`
    console.log(`[Probing] ${def.companyName} -> ${endpoint}`)

    try {
      // 1. Probe Page 1 (offset: 0, limit: 20)
      const resPage1 = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: '' }),
      })

      if (!resPage1.ok) {
        results.push({
          employer: def.companyName,
          tenant,
          host,
          site,
          endpoint,
          status: `HTTP ${resPage1.status}`,
          totalRequisitions: 0,
          page1Count: 0,
          page2Count: 0,
          sampleJobTitle: 'N/A',
          sampleJobUrl: 'N/A',
          sampleReqId: 'N/A',
          nonSWEFiltered: 0,
          sweRetained: 0,
        })
        continue
      }

      const data1 = await resPage1.json() as any
      const total = typeof data1.total === 'number' ? data1.total : 0
      const postings1 = Array.isArray(data1.jobPostings) ? data1.jobPostings : []

      // 2. Probe Page 2 (offset: 20, limit: 20) if total > 20
      let page2Count = 0
      let postings2: any[] = []
      if (total > 20) {
        const resPage2 = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'application/json',
          },
          body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 20, searchText: '' }),
        })
        if (resPage2.ok) {
          const data2 = await resPage2.json() as any
          postings2 = Array.isArray(data2.jobPostings) ? data2.jobPostings : []
          page2Count = postings2.length
        }
      }

      // Check sample posting
      const sampleItem = postings1[0]
      const sampleTitle = sampleItem?.title || 'None'
      const sampleExtPath = sampleItem?.externalPath || ''
      const sampleJobUrl = sampleExtPath
        ? `https://${tenant}.${host}.myworkdayjobs.com/en-US/${site}${sampleExtPath}`
        : 'N/A'
      const sampleReqId = sampleItem?.bulletFields?.[0] || sampleExtPath.split('_').pop() || 'N/A'

      // Check role classifier on the returned items
      const combined = [...postings1, ...postings2]
      let nonSWE = 0
      let swe = 0
      for (const item of combined) {
        const evalRes = isSoftwareEngineeringRole(item.title)
        if (evalRes.isSoftwareEngineering) swe++
        else nonSWE++
      }

      results.push({
        employer: def.companyName,
        tenant,
        host,
        site,
        endpoint,
        status: 'SUCCESS (200 OK & Verified JSON)',
        totalRequisitions: total,
        page1Count: postings1.length,
        page2Count,
        sampleJobTitle: sampleTitle,
        sampleJobUrl,
        sampleReqId,
        nonSWEFiltered: nonSWE,
        sweRetained: swe,
      })
    } catch (err: any) {
      results.push({
        employer: def.companyName,
        tenant,
        host,
        site,
        endpoint,
        status: `Network Error: ${err.message}`,
        totalRequisitions: 0,
        page1Count: 0,
        page2Count: 0,
        sampleJobTitle: 'N/A',
        sampleJobUrl: 'N/A',
        sampleReqId: 'N/A',
        nonSWEFiltered: 0,
        sweRetained: 0,
      })
    }
  }

  console.log('\n--- WORKDAY 15 EMPLOYERS AUDIT SUMMARY ---')
  console.table(results.map(r => ({
    Employer: r.employer,
    Status: r.status,
    TotalRequisitions: r.totalRequisitions,
    Page1: r.page1Count,
    Page2: r.page2Count,
    SWE: r.sweRetained,
    NonSWEFiltered: r.nonSWEFiltered,
  })))

  console.log('\n--- SAMPLE DEEP-LINK VERIFICATION ---')
  for (const r of results) {
    console.log(`[${r.employer}] Sample: "${r.sampleJobTitle}" -> ${r.sampleJobUrl}`)
  }
}

validateWorkday15().catch(console.error)
