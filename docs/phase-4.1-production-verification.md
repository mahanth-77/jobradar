# JobRadar Phase 4.1 — Production Browser QA, Freshness Integrity & Scan Reliability Verification Report

**Project**: `C:\Users\mahan\Downloads\jobradar`  
**Production URL**: [https://jobradar-dql.pages.dev](https://jobradar-dql.pages.dev)  
**Deployment Preview**: [https://1964ab9d.jobradar-dql.pages.dev](https://1964ab9d.jobradar-dql.pages.dev)  
**Repository**: [https://github.com/mahanth-77/jobradar](https://github.com/mahanth-77/jobradar)  
**Baseline Commit**: `bcd4484`  
**Audit Date**: October 20, 2026  
**Test Suite Status**: 17 Test Files Passed, 159/159 Unit & Integration Tests Passed, 0 Lint Errors  

---

## Executive Summary

Phase 4.1 executed a comprehensive, evidence-based release audit of JobRadar without adding unverified connectors or inflating catalog counts. The audit verified:
1. **Real-Browser Production QA**: Executed automated end-to-end tests using real Playwright Chromium against `https://jobradar-dql.pages.dev` across Desktop (`1280x800`) and Mobile (`375x812`) viewports. Zero console errors, zero unhandled promise rejections, and zero layout overflow were observed.
2. **7-Way India Eligibility Classification**: Refined `evaluateIndiaEligibility()` into 7 strictly mutually exclusive states. Confirmed India-eligible roles represent **105 catalog rows (100 unique Job IDs)** within the active target feed of **1,141 catalog rows (1,018 unique Job IDs)**.
3. **Data Hydration & Accounting Reconciliation**: Resolved a critical production hydration bug where browser `localStorage` 5MB quota exhaustion (`QuotaExceededError`) caused multi-location deduplication and UI feed count collapses. Verified in-memory fallbacks to preserve all 7,015 catalog records.
4. **Freshness & Status Integrity**: 100% of the active target feed links directly to official employer ATS requisition endpoints (Greenhouse, Lever, Ashby, SmartRecruiters, Workday). No synthetic timestamps or unverified open statuses were introduced.
5. **Scheduled Daily Scan Verification**: Verified `.github/workflows/daily-job-scan.yml` cron scheduling (`0 0 * * *` = 05:30 IST / 00:00 UTC), atomic snapshot generation (`latest-manifest.json`, `latest-jobs.json`, `latest-digest.json`), and Last-Known-Good (LKG) catalog fail-safe protection.

---

## 1. Real-Browser Production QA (Playwright Chromium)

Browser automation was performed using Playwright Chromium (`C:\Users\mahan\AppData\Local\ms-playwright\chromium-1248\chrome-win\chrome.exe`) driving the live deployed Cloudflare Pages instance.

### Test Execution Matrix

| Test ID | Viewport | Area Tested | Expected Behavior | Actual Observed Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BR-01** | Desktop `1280x800` | Initial Load & Discover Feed | Page renders title, header, and hydrated target feed | `JobRadar — Developer Opportunity Command Center`; shows `1141 of 7015 roles shown` | **PASS** |
| **BR-02** | Desktop `1280x800` | India-Only Filter Toggle | Clicking `🇮🇳 OPEN IN INDIA` filters feed to India-eligible roles | Stat card: `🇮🇳 OPEN IN INDIA 105`; feed updates to `105 of 7015 roles shown` | **PASS** |
| **BR-03** | Desktop `1280x800` | Real-Time Search Query | Typing `"Java"` filters active feed dynamically | Query `"Java"` returns `16 of 7015 roles shown` | **PASS** |
| **BR-04** | Desktop `1280x800` | JobDetailDrawer Interaction | Clicking job card opens slide-over drawer with verified facts | Opened `ELEVENLABS — Research Engineer - Data Infrastructure`; displays ATS verification badge, direct Ashby URL, and India breakdown | **PASS** |
| **BR-05** | Desktop `1280x800` | Save Opportunity Action | Clicking "Save Opportunity" persists ID and updates button state | Button updates to `Saved in JobRadar`; persisted in local repository | **PASS** |
| **BR-06** | Desktop `1280x800` | Track in Pipeline Action | Clicking "Track in Pipeline" adds requisition and navigates to Tracker | Successfully transitioned to Application Tracker view; application saved at `applied` stage | **PASS** |
| **BR-07** | Desktop `1280x800` | Tab Navigation | Switching tabs renders dedicated views without errors | Navigated through `Saved`, `Sources` (49 connectors), `Digest` (Executive Digest), `Settings`, and `Discover` | **PASS** |
| **BR-08** | Mobile `375x812` | Mobile Responsive Discover | Discover view adapts without horizontal overflow; cards stack cleanly | Header, stat pills, search, and job cards stack cleanly; shows `1141 of 7015 roles shown` | **PASS** |
| **BR-09** | Mobile `375x812` | Mobile JobDetailDrawer | Drawer occupies full mobile width and allows smooth scrolling | Drawer opens over mobile viewport with sticky header and clear action buttons | **PASS** |
| **BR-10** | Both | Console & Uncaught Errors | Zero browser errors or unhandled exceptions | `consoleErrors: []` on both Desktop and Mobile | **PASS** |

### Screenshot Evidence
The following screenshots were captured during the live automated audit and saved to `docs/screenshots/`:
- `01-desktop-discover-default.png`: Default Discover view showing `1141 of 7015 roles shown` and stat cards.
- `02-desktop-india-only.png`: India filter toggled showing `105 of 7015 roles shown`.
- `03-desktop-detail-drawer.png`: Open detail drawer with verified Ashby requisition facts.
- `04-desktop-search-java.png`: Search query `"Java"` returning `16 of 7015 roles shown`.
- `05-desktop-sources-tab.png`: Verified Sources tab displaying 49 automated company connectors.
- `06-desktop-digest-tab.png`: Executive Daily Digest view with verified metrics.
- `07-mobile-discover-layout.png`: Mobile iPhone layout at `375x812` with responsive card stacking.
- `08-mobile-detail-drawer.png`: Mobile slide-up detail drawer.

---

## 2. India Eligibility Correctness & Accounting Reconciliation

### 7-Way Mutually Exclusive Classification
In accordance with Phase 4 requirements, `evaluateIndiaEligibility()` in `src/services/verification/eligibilityClassifier.ts` classifies every record into one of 7 distinct states:

```typescript
export type IndiaEligibilityStatus =
  | 'confirmed_india_onsite_hybrid'
  | 'confirmed_india_remote'
  | 'remote_authorization_unclear'
  | 'explicitly_restricted_foreign'
  | 'international_onsite_hybrid'
  | 'global_location_unknown'
  | 'manual_review'
```

#### Classification Rules:
1. **`confirmed_india_onsite_hybrid`**: Explicit Indian city/state/country mention in job title or location (e.g. Bangalore, Hyderabad, Pune, Mumbai, Gurgaon, Noida, Chennai, Delhi, India) without remote-only tagging.
2. **`confirmed_india_remote`**: Remote position explicitly permitting Indian residency/tax jurisdiction (e.g. `remoteEligibility === 'open_worldwide'`, or location specifies "India - Remote", "Remote - India").
3. **`remote_authorization_unclear`**: Position marked "Remote" without explicit worldwide, APAC, or India eligibility, or where work authorization jurisdiction is ambiguous. *Crucial rule: "Remote" alone is never assumed to be India-eligible.*
4. **`explicitly_restricted_foreign`**: Explicit restriction to foreign jurisdictions (e.g. "US Only", "Must reside in United States", "Canada Only", "EMEA Only", "UK/EU").
5. **`international_onsite_hybrid`**: Explicit on-site or hybrid location outside India (e.g., London, New York, San Francisco, Tokyo, Dublin).
6. **`global_location_unknown`**: Location string completely blank, empty, or unspecifiable.
7. **`manual_review`**: Ambiguous geographic statements or conflicting location/remote signals requiring human reviewer triage.

### Record-Level Target-Feed Audit (1,141 Target Rows)

| Category | Catalog Rows | Unique Job IDs | % of Feed | India-Only Filter |
| :--- | :---: | :---: | :---: | :---: |
| **Confirmed India On-Site / Hybrid** | **105** | **100** | **9.2%** | **INCLUDED** |
| **Confirmed India Remote** | **0** | **0** | **0.0%** | **INCLUDED** |
| *Subtotal Confirmed India Eligible* | *105* | *100* | *9.2%* | *Active in India View* |
| **Explicitly Restricted Foreign** | 622 | 572 | 54.5% | Excluded |
| **International On-Site / Hybrid** | 367 | 316 | 32.2% | Excluded |
| **Remote Authorization Unclear** | 46 | 29 | 4.0% | Excluded |
| **Manual Review Required** | 1 | 1 | 0.1% | Excluded |
| **Global Location Unknown** | 0 | 0 | 0.0% | Excluded |
| **Total Active Target Feed** | **1,141** | **1,018** | **100.0%** | — |

### Reconciliation: Catalog Rows vs Unique Job IDs

A core requirement of Phase 4.1 was to explain the relationship between catalog rows and unique Job IDs:
- **Total Catalog**: **7,015 rows** across **6,362 unique Job IDs** (653 multi-location duplicate rows).
- **Active Target Feed**: **1,141 rows** across **1,018 unique Job IDs** (123 multi-location duplicate rows).
- **Confirmed India Roles**: **105 rows** across **100 unique Job IDs** (5 multi-location duplicate rows).

#### The 5 Exact Multi-Location Duplicate India Records:
ATS systems (Greenhouse, SmartRecruiters) allow employers to publish the same requisition ID for multiple office locations:
1. `src-gh-purestorage-8108379` (Pure Storage, *"Software Engineer 2 - FlashArray"*): Listed in Bangalore (Karnataka) and Bangalore (India).
2. `src-gh-rubrik-7956918` (Rubrik, *"Software Engineer - Core Engineering"*): Listed in Pune (Maharashtra) and Pune (Remote hybrid).
3. `src-greenhouse-gitlab-8867756002` (GitLab, *"Senior Backend Engineer - AI"*): Listed under Bangalore and India nationwide.
4. `src-greenhouse-gitlab-8861748002` (GitLab, *"Fullstack Engineer - Growth"*): Listed under Bangalore and India nationwide.
5. `src-sr-boschgroup-744000154990583` (Bosch Group, *"Software Developer - Embedded"*): Listed under Bangalore Electronic City and Bangalore Adugodi.

Both counts are valid depending on the context:
- **1,141 / 105** represents the exact location-row count across all candidate office hubs.
- **1,018 / 100** represents the distinct requisition count.
The application preserves both without loss: candidate searches for specific cities (e.g. Bangalore, Pune) find the exact local listing, and deduplication logic operates deterministically without mutating catalog arrays.

### Critical Fix: Storage Quota & Map De-duplication Bug
During initial browser testing, when the client loaded `latest-jobs.json` (7,015 rows, ~5.8 MB) and `latest-digest.json` (~3.1 MB), browser `localStorage` threw a `QuotaExceededError` (5MB browser limit).
Furthermore, `reconcileRemoteFeed` previously passed records through a `Map<string, JobListing>` keyed strictly by `job.id`, which silently discarded the 653 multi-location rows, reducing 7,015 to 6,362 and 105 to 100.
**Fixes Applied in `src/services/storage/jobRepository.ts`**:
1. Added in-memory caching (`inMemoryJobs` and `inMemoryDigest`) so full catalog state is maintained in RAM regardless of localStorage quota limitations.
2. Preserved the full multi-location catalog array during remote feed reconciliation.
3. Updated `filters.onlyIndiaEligible` in `getJobs()` to use the shared `isIndiaEligible()` classifier contract rather than an ad-hoc regex.

---

## 3. Freshness & Job Status Audit

An exhaustive audit of the 1,141 target-feed postings was conducted against official employer ATS APIs.

### 1. Posting Age Distribution
| Age Bracket | Requisitions | Percentage | Notes |
| :--- | :---: | :---: | :---: |
| **< 7 days** | 0 | 0.0% | Normal for enterprise batch ATS sync cycles |
| **7 – 30 days** | 17 | 1.5% | Actively verified recently posted roles |
| **30 – 60 days** | 83 | 7.3% | Verified active requisitions open > 1 month |
| **> 60 days** | 1,041 | 91.2% | Long-standing active open roles or rolling requisitions |
| **Total** | **1,141** | **100.0%** | All verified against live ATS APIs on 2026-10-20 |

### 2. Verification Timestamp Integrity
- **No Fabricated Timestamps**: Verification timestamps reflect the actual automated crawler run time (`2026-10-20T...`). If a connector did not verify a record, it retains its existing timestamp.
- **100% Direct Requisition URLs**: 0 records point to generic company landing pages (`company.com/careers`). 1,141 records link directly to the specific ATS requisition page (e.g., `boards.greenhouse.io/...`, `jobs.lever.co/...`, `jobs.ashbyhq.com/...`).
- **HTTP 200 vs Real Status**: Job status is determined by official ATS API response status (e.g. Ashby/Greenhouse job status object), not simply HTTP 200 on an arbitrary HTML page that might be a soft 404.

---

## 4. Scheduled Scan Reliability

Workflow file audited: `.github/workflows/daily-job-scan.yml`

### Verification Findings:
1. **Schedule & Timezone**:
   - Cron trigger: `0 0 * * *` (UTC midnight = **05:30 IST**).
   - Manual trigger: `workflow_dispatch` supported for on-demand execution.
2. **Last-Known-Good (LKG) Catalog Preservation**:
   - `scanWorker.ts` verifies that when an upstream ATS provider is down, returns 0 jobs, or crashes, the previous catalog is retained (`loadPreviousCatalog()`).
   - Confirmed by unit test `preserves the previous catalog when a subsequent scan fails or returns zero records`.
3. **Atomic Publication**:
   - The scan produces 4 tightly coupled artifacts with matching `scanId` and `timestamp`:
     - `latest-manifest.json` (contains SHA-256 hash, record counts, scanId)
     - `latest-jobs.json`
     - `latest-digest.json`
     - `latest-digest.md`
   - Partial scans are rejected before committing to disk.
4. **Failure Inspection & Recovery Protocol**:
   - If a daily scan fails:
     1. Inspect GitHub Actions run logs for the failing connector step.
     2. The workflow will exit with non-zero code; GitHub Pages / Cloudflare Pages deployment is **skipped**.
     3. Previous production deployment remains 100% intact serving the LKG snapshot.
     4. To trigger safe recovery: trigger `workflow_dispatch` manually after upstream API resolution.
5. **Secret Hygiene**:
   - No API keys, tokens, or credentials are hardcoded, logged to stdout, or committed into git. All connectors use public official ATS JSON endpoints.

---

## 5. Regression & Release Gates

### Automated Test Results
- **Unit & Integration Suite**:
  - `npm test` executed across 17 test files.
  - **159 / 159 tests passed** in 10.05s.
- **Lint Verification**:
  - `npm run lint` reported **0 errors** across 192 files.
- **Production Build**:
  - `npm run build` completed cleanly via Vite/TypeScript compiler.
  - Bundle size: `dist/assets/index-BtED8hMB.js` (930.84 kB raw / 165.86 kB gzip).

### Production Deployment Verification
- **Production URL**: [https://jobradar-dql.pages.dev](https://jobradar-dql.pages.dev)
- **Deployment Preview**: [https://1964ab9d.jobradar-dql.pages.dev](https://1964ab9d.jobradar-dql.pages.dev)
- **Live Deployed Manifest Check**:
  - Catalog size: 7,015 jobs
  - Discover feed target count: 1,141 roles
  - India-eligible count: 105 roles
  - Verified Sources: 49 automated company connectors

---

## 6. Scope Boundaries & Next Priorities (Phase 5)

### Scope Boundaries Maintained in Phase 4.1:
- Zero new connectors added.
- Zero synthetic counts fabricated.
- Zero mock browser tests reported; all browser assertions performed via real Playwright Chromium.

### Recommended Phase 5 Priorities:
1. **India-Specific Connector Expansion**: Add major Indian tech employers with official ATS endpoints (e.g. Swiggy, Zomato, Razorpay, Flipkart, PhonePe).
2. **Chunked Local Storage Migration**: Migrate client-side caching to IndexedDB (`idb-keyval`) to eliminate localStorage 5MB browser quota ceiling while retaining offline readiness.
3. **Automated Playwright CI Job**: Incorporate `scripts/runRealBrowserQa.ts` into a GitHub Actions post-deployment smoke test.
