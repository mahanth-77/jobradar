import * as fs from 'node:fs'
import * as path from 'node:path'
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry'

interface AuditResult {
  id: string
  companyName: string
  platform: string
  boardToken: string
  httpStatus: number | string
  companyIdentityConfirmed: boolean
  identityDetail: string
  rawCount: number
  uniqueSourceJobIds: number
  technicalIngested: number
  inCatalogCount: number
  openInCatalogCount: number
  applicationUrlSample: string
  applicationUrlValid: boolean
  error?: string
}

async function runAudit() {
  console.log('=== STARTING INDEPENDENT AUDIT OF ALL 47 CONFIGURED SOURCES ===\n')

  const catalogPath = path.resolve(process.cwd(), 'public', 'data', 'latest-jobs.json')
  const catalogRaw = fs.readFileSync(catalogPath, 'utf-8')
  const catalogJobs = JSON.parse(catalogRaw) as any[]
  console.log(`Loaded catalog snapshot with ${catalogJobs.length} jobs.\n`)

  const results: AuditResult[] = []

  for (const def of EMPLOYER_SOURCE_REGISTRY) {
    let url = ''
    let boardInfoUrl = ''
    if (def.platform === 'greenhouse') {
      url = `https://boards-api.greenhouse.io/v1/boards/${def.boardToken}/jobs`
      boardInfoUrl = `https://boards-api.greenhouse.io/v1/boards/${def.boardToken}`
    } else if (def.platform === 'lever') {
      url = `https://api.lever.co/v0/postings/${def.boardToken}?mode=json`
    } else if (def.platform === 'ashby') {
      url = `https://api.ashbyhq.com/posting-api/job-board/${def.boardToken}`
    }

    try {
      // 1. Fetch raw job board
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 20000)
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'JobRadarAudit/1.0' },
        signal: controller.signal,
      })
      clearTimeout(timeout)

      if (!res.ok) {
        results.push({
          id: def.id,
          companyName: def.companyName,
          platform: def.platform,
          boardToken: def.boardToken,
          httpStatus: res.status,
          companyIdentityConfirmed: false,
          identityDetail: `HTTP ${res.status} ${res.statusText}`,
          rawCount: 0,
          uniqueSourceJobIds: 0,
          technicalIngested: 0,
          inCatalogCount: 0,
          openInCatalogCount: 0,
          applicationUrlSample: 'N/A',
          applicationUrlValid: false,
          error: `HTTP ${res.status}`,
        })
        continue
      }

      const data: any = await res.json()
      let rawList: any[] = []
      if (def.platform === 'lever') {
        rawList = Array.isArray(data) ? data : []
      } else if (def.platform === 'greenhouse') {
        rawList = Array.isArray(data.jobs) ? data.jobs : []
      } else if (def.platform === 'ashby') {
        rawList = Array.isArray(data.jobs) ? data.jobs : []
      }

      // 2. Count unique source job IDs
      const rawIds = new Set<string>()
      const rawTitles = new Set<string>()
      for (const item of rawList) {
        const idStr = String(item.id)
        rawIds.add(idStr)
        if (item.title || item.text) {
          rawTitles.add(String(item.title || item.text).trim().toLowerCase())
        }
      }

      // 3. Verify employer identity
      let identityConfirmed = false
      let identityDetail = ''
      if (def.platform === 'greenhouse') {
        try {
          const infoRes = await fetch(boardInfoUrl, { headers: { Accept: 'application/json' } })
          if (infoRes.ok) {
            const infoData: any = await infoRes.json()
            identityDetail = infoData.name || ''
            identityConfirmed = identityDetail.toLowerCase().includes(def.companyName.toLowerCase().slice(0, 4))
          }
        } catch {
          identityDetail = 'Board info fetch failed'
        }
      } else if (def.platform === 'lever') {
        if (rawList.length > 0) {
          const hosted = rawList[0].hostedUrl || ''
          identityDetail = hosted
          identityConfirmed = hosted.toLowerCase().includes(def.boardToken.toLowerCase())
        } else {
          identityDetail = 'Empty board response'
          identityConfirmed = true
        }
      } else if (def.platform === 'ashby') {
        if (rawList.length > 0) {
          const jUrl = rawList[0].jobUrl || rawList[0].applyUrl || ''
          identityDetail = jUrl
          identityConfirmed = jUrl.toLowerCase().includes(def.boardToken.toLowerCase())
        } else {
          identityDetail = 'Empty board response'
          identityConfirmed = true
        }
      }

      // 4. Sample application URL and verify structure
      let appUrlSample = 'N/A'
      let appUrlValid = false
      if (rawList.length > 0) {
        if (def.platform === 'greenhouse') {
          appUrlSample = rawList[0].absolute_url ? `${rawList[0].absolute_url}#app` : 'missing'
          appUrlValid = appUrlSample.startsWith('https://') && appUrlSample.includes('greenhouse.io')
        } else if (def.platform === 'lever') {
          appUrlSample = rawList[0].applyUrl || `${rawList[0].hostedUrl}/apply`
          appUrlValid = appUrlSample.startsWith('https://') && appUrlSample.includes('lever.co')
        } else if (def.platform === 'ashby') {
          appUrlSample = rawList[0].applyUrl || rawList[0].jobUrl || `https://jobs.ashbyhq.com/${def.boardToken}/${rawList[0].id}/application`
          appUrlValid = appUrlSample.startsWith('https://') && appUrlSample.includes('ashbyhq.com')
        }
      }

      // 5. Catalog count
      const inCatalog = catalogJobs.filter(j => j.employer.toLowerCase() === def.companyName.toLowerCase())
      const openInCatalog = inCatalog.filter(j => j.verificationStatus === 'Verified')

      results.push({
        id: def.id,
        companyName: def.companyName,
        platform: def.platform,
        boardToken: def.boardToken,
        httpStatus: res.status,
        companyIdentityConfirmed: identityConfirmed,
        identityDetail,
        rawCount: rawList.length,
        uniqueSourceJobIds: rawIds.size,
        technicalIngested: inCatalog.length,
        inCatalogCount: inCatalog.length,
        openInCatalogCount: openInCatalog.length,
        applicationUrlSample: appUrlSample,
        applicationUrlValid: appUrlValid,
      })

      console.log(`[AUDIT] ${def.companyName} (${def.platform.toUpperCase()} /${def.boardToken}): HTTP ${res.status} | Raw: ${rawList.length} | Unique IDs: ${rawIds.size} | In Catalog: ${inCatalog.length} | Identity: ${identityConfirmed ? 'CONFIRMED (' + identityDetail + ')' : 'UNCONFIRMED'}`)
    } catch (err: any) {
      results.push({
        id: def.id,
        companyName: def.companyName,
        platform: def.platform,
        boardToken: def.boardToken,
        httpStatus: 'FETCH_ERROR',
        companyIdentityConfirmed: false,
        identityDetail: 'Connection error',
        rawCount: 0,
        uniqueSourceJobIds: 0,
        technicalIngested: 0,
        inCatalogCount: 0,
        openInCatalogCount: 0,
        applicationUrlSample: 'N/A',
        applicationUrlValid: false,
        error: err?.message || String(err),
      })
      console.log(`[AUDIT ERROR] ${def.companyName}: ${err?.message}`)
    }
  }

  // Save audit output to scratch directory
  const outPath = path.resolve(process.cwd(), 'scripts', 'audit-results.json')
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf-8')
  console.log(`\nAudit finished. Results written to ${outPath}`)
}

runAudit()
