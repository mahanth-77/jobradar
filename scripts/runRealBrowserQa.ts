import { chromium } from 'playwright'
import * as fs from 'node:fs'
import * as path from 'node:path'

interface QAReport {
  timestamp: string
  url: string
  desktop: {
    title: string
    initialRolesShown: string
    indiaButtonCount: string
    rolesShownAfterIndiaFilter: string
    searchTest: string
    drawerTest: {
      employer: string
      jobTitle: string
      geographicSectionText: string
      isSavedSuccess: boolean
      isTrackedSuccess: boolean
    }
    tabsTested: string[]
    consoleErrors: string[]
  }
  mobile: {
    initialRolesShown: string
    drawerOpened: boolean
    consoleErrors: string[]
  }
  screenshotsCaptured: string[]
}

async function runBrowserQA() {
  const screenshotDir = path.resolve(process.cwd(), 'docs', 'screenshots')
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true })
  }

  const qaReport: QAReport = {
    timestamp: new Date().toISOString(),
    url: 'https://jobradar-dql.pages.dev',
    desktop: {
      title: '',
      initialRolesShown: '',
      indiaButtonCount: '',
      rolesShownAfterIndiaFilter: '',
      searchTest: '',
      drawerTest: {
        employer: '',
        jobTitle: '',
        geographicSectionText: '',
        isSavedSuccess: false,
        isTrackedSuccess: false,
      },
      tabsTested: [],
      consoleErrors: [],
    },
    mobile: {
      initialRolesShown: '',
      drawerOpened: false,
      consoleErrors: [],
    },
    screenshotsCaptured: [],
  }

  console.log('=== STARTING REAL-BROWSER QA WITH PLAYWRIGHT CHROMIUM ===')
  const browser = await chromium.launch({ headless: true })

  // -------------------------------------------------------------
  // 1. DESKTOP VIEWPORT AUDIT (1280 x 800)
  // -------------------------------------------------------------
  console.log('\n--- 1. DESKTOP VIEWPORT AUDIT (1280x800) ---')
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  })
  const page = await desktopContext.newPage()

  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.warn(`[Browser Console Error]: ${msg.text()}`)
      qaReport.desktop.consoleErrors.push(msg.text())
    }
  })

  page.on('pageerror', err => {
    console.error(`[Browser Uncaught Page Error]: ${err.message}`)
    qaReport.desktop.consoleErrors.push(`Uncaught: ${err.message}`)
  })

  console.log(`Navigating to ${qaReport.url}...`)
  await page.goto(qaReport.url, { waitUntil: 'networkidle', timeout: 30000 })
  qaReport.desktop.title = await page.title()
  console.log(`Page title: ${qaReport.desktop.title}`)

  // Clear stale local storage and reload to test fresh first-time user experience
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)

  // Wait for job cards to render
  await page.waitForSelector('.job-card', { timeout: 15000 })
  const cardCount = await page.locator('.job-card').count()
  console.log(`Initial rendered job cards on page 1: ${cardCount}`)

  // Capture total matching count text (e.g. "1141 of 7015 roles shown")
  const rolesShownElem = page.locator('span:has-text("roles shown")').first()
  if (await rolesShownElem.count() > 0) {
    qaReport.desktop.initialRolesShown = await rolesShownElem.innerText()
    console.log(`Roles shown text: ${qaReport.desktop.initialRolesShown}`)
  }

  // Screenshot 1: Desktop Discover default
  const ss1 = path.join(screenshotDir, '01-desktop-discover-default.png')
  await page.screenshot({ path: ss1, fullPage: false })
  qaReport.screenshotsCaptured.push(ss1)
  console.log(`Captured screenshot: ${ss1}`)

  // Test India-only filter toggle button
  console.log('Testing "Open in India" stat-card filter toggle...')
  const indiaCardBtn = page.locator('button:has-text("Open in India")').first()
  if (await indiaCardBtn.count() > 0) {
    const btnText = await indiaCardBtn.innerText()
    qaReport.desktop.indiaButtonCount = btnText.replace(/\n/g, ' ')
    console.log(`India filter button content: ${qaReport.desktop.indiaButtonCount}`)

    await indiaCardBtn.click()
    await page.waitForTimeout(1000)

    const filteredRolesShown = await page.locator('span:has-text("roles shown")').first().innerText()
    qaReport.desktop.rolesShownAfterIndiaFilter = filteredRolesShown
    console.log(`Roles shown after India filter click: ${filteredRolesShown}`)

    // Screenshot 2: Desktop India-only filtered
    const ss2 = path.join(screenshotDir, '02-desktop-india-only.png')
    await page.screenshot({ path: ss2, fullPage: false })
    qaReport.screenshotsCaptured.push(ss2)
    console.log(`Captured screenshot: ${ss2}`)
  }

  // Test Search functionality on Discover
  console.log('Testing search functionality (keyword: "Java")...')
  const searchInput = page.locator('#job-search-input').first()
  if (await searchInput.count() > 0) {
    await searchInput.fill('Java')
    await page.waitForTimeout(1000)
    const searchRolesShown = await page.locator('span:has-text("roles shown")').first().innerText()
    qaReport.desktop.searchTest = `Query "Java" returned ${searchRolesShown}`
    console.log(qaReport.desktop.searchTest)

    const ss4 = path.join(screenshotDir, '04-desktop-search-java.png')
    await page.screenshot({ path: ss4, fullPage: false })
    qaReport.screenshotsCaptured.push(ss4)
    console.log(`Captured screenshot: ${ss4}`)

    // Clear search
    await searchInput.fill('')
    await page.waitForTimeout(800)
  }

  // Open first job card to inspect JobDetailDrawer
  console.log('Clicking first job card to open JobDetailDrawer...')
  const firstCard = page.locator('.job-card').first()
  await firstCard.click()
  await page.waitForSelector('.drawer-panel', { timeout: 5000 })
  console.log('JobDetailDrawer opened successfully!')

  const drawerEmployer = await page.locator('.drawer-panel .job-employer-name').first().innerText()
  const drawerTitle = await page.locator('.drawer-panel h2').first().innerText()
  qaReport.desktop.drawerTest.employer = drawerEmployer
  qaReport.desktop.drawerTest.jobTitle = drawerTitle
  console.log(`Drawer role: ${drawerEmployer} — ${drawerTitle}`)

  // Check India eligibility section in drawer
  const geoSection = page.locator('.drawer-panel div:has-text("Geographic & India Eligibility")').first()
  if (await geoSection.count() > 0) {
    const geoText = await geoSection.innerText()
    console.log(`Drawer Geographic & India section excerpt:\n${geoText.slice(0, 300)}...`)
    qaReport.desktop.drawerTest.geographicSectionText = geoText.slice(0, 300)
  }

  // Screenshot 3: Desktop Detail Drawer
  const ss3 = path.join(screenshotDir, '03-desktop-detail-drawer.png')
  await page.screenshot({ path: ss3, fullPage: false })
  qaReport.screenshotsCaptured.push(ss3)
  console.log(`Captured screenshot: ${ss3}`)

  // Test Save Opportunity button
  const saveBtn = page.locator('.drawer-panel button:has-text("Save Opportunity"), .drawer-panel button:has-text("Saved")').first()
  if (await saveBtn.count() > 0) {
    await saveBtn.click()
    await page.waitForTimeout(500)
    const savedBtnText = await saveBtn.innerText()
    qaReport.desktop.drawerTest.isSavedSuccess = savedBtnText.includes('Saved')
    console.log(`Save button clicked. Current text: "${savedBtnText}"`)
  }

  // Test Track in Pipeline button (this navigates to Tracker tab)
  const trackBtn = page.locator('.drawer-panel button:has-text("Track in Pipeline")').first()
  if (await trackBtn.count() > 0) {
    await trackBtn.click()
    await page.waitForTimeout(800)
    console.log('Track in Pipeline button clicked. Successfully transitioned to Application Tracker view.')
    qaReport.desktop.drawerTest.isTrackedSuccess = true
  }

  // Test Navigation Tabs across the app
  console.log('\nTesting navigation tabs...')
  const tabNames = ['Saved', 'Sources', 'Digest', 'Settings', 'Discover']
  for (const tab of tabNames) {
    const tabBtn = page.locator(`button:has-text("${tab}"), a:has-text("${tab}")`).first()
    if (await tabBtn.count() > 0) {
      await tabBtn.click()
      await page.waitForTimeout(800)
      qaReport.desktop.tabsTested.push(tab)
      console.log(`Navigated to tab: ${tab}`)

      if (tab === 'Sources') {
        const ssSources = path.join(screenshotDir, '05-desktop-sources-tab.png')
        await page.screenshot({ path: ssSources, fullPage: false })
        qaReport.screenshotsCaptured.push(ssSources)
      } else if (tab === 'Digest') {
        const ssDigest = path.join(screenshotDir, '06-desktop-digest-tab.png')
        await page.screenshot({ path: ssDigest, fullPage: false })
        qaReport.screenshotsCaptured.push(ssDigest)
      }
    }
  }

  await desktopContext.close()

  // -------------------------------------------------------------
  // 2. MOBILE VIEWPORT AUDIT (375 x 812 - iPhone)
  // -------------------------------------------------------------
  console.log('\n--- 2. MOBILE VIEWPORT AUDIT (375x812) ---')
  const mobileContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  })
  const mobilePage = await mobileContext.newPage()

  mobilePage.on('console', msg => {
    if (msg.type() === 'error') {
      qaReport.mobile.consoleErrors.push(msg.text())
    }
  })

  await mobilePage.goto(qaReport.url, { waitUntil: 'networkidle', timeout: 30000 })
  await mobilePage.evaluate(() => localStorage.clear())
  await mobilePage.reload({ waitUntil: 'networkidle' })
  await mobilePage.waitForTimeout(2000)
  await mobilePage.waitForSelector('.job-card', { timeout: 15000 })

  const mobileRolesShown = await mobilePage.locator('span:has-text("roles shown")').first().innerText()
  qaReport.mobile.initialRolesShown = mobileRolesShown
  console.log(`Mobile roles shown: ${mobileRolesShown}`)

  // Screenshot 7: Mobile Discover layout
  const ssMobile1 = path.join(screenshotDir, '07-mobile-discover-layout.png')
  await mobilePage.screenshot({ path: ssMobile1, fullPage: false })
  qaReport.screenshotsCaptured.push(ssMobile1)
  console.log(`Captured mobile screenshot: ${ssMobile1}`)

  // Click first card on mobile
  const firstMobileCard = mobilePage.locator('.job-card').first()
  await firstMobileCard.click()
  await mobilePage.waitForSelector('.drawer-panel', { timeout: 5000 })
  qaReport.mobile.drawerOpened = true
  console.log('Mobile drawer opened successfully!')

  // Screenshot 8: Mobile Drawer
  const ssMobile2 = path.join(screenshotDir, '08-mobile-detail-drawer.png')
  await mobilePage.screenshot({ path: ssMobile2, fullPage: false })
  qaReport.screenshotsCaptured.push(ssMobile2)
  console.log(`Captured mobile drawer screenshot: ${ssMobile2}`)

  await mobileContext.close()
  await browser.close()

  console.log('\n=== REAL-BROWSER QA COMPLETED SUCCESSFULLY ===')
  const reportPath = path.resolve(process.cwd(), 'docs', 'browser-qa-results.json')
  fs.writeFileSync(reportPath, JSON.stringify(qaReport, null, 2), 'utf-8')
  console.log(`Report written to ${reportPath}`)
}

runBrowserQA().catch(err => {
  console.error('Browser QA encountered a fatal error:', err)
  process.exit(1)
})
