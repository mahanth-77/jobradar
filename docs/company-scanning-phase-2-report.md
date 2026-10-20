# JobRadar — Phase 2 Completion Report: Closing the Company Scanning Gap

**Execution Date:** 2026-10-20  
**Repository:** [https://github.com/mahanth-77/jobradar](https://github.com/mahanth-77/jobradar)  
**Production Site:** [https://jobradar-dql.pages.dev](https://jobradar-dql.pages.dev)  
**Production Manifest:** [https://jobradar-dql.pages.dev/data/latest-manifest.json](https://jobradar-dql.pages.dev/data/latest-manifest.json)  
**Branch:** `master`  

---

## 1. Executive Summary & Before-and-After Metrics

Phase 2 focused on closing the 418-company scanning gap across all canonical companies in the JobRadar directory without compromising data integrity, without inventing fake endpoints, and without bypassing authentication or rate limits.

Through empirical testing across all 418 gap companies, we reverse-engineered the public, unauthenticated Workday Candidate Experience Service (CXS API) and created a reusable, production-grade `WorkdayConnector`. We successfully expanded automated scanning to **15 major enterprises**, boosting automated coverage from 34 to **49 companies** while maintaining 100% truthful status accounting for the remaining 403 companies.

### Before vs. After Summary

| Metric | Phase 1 Reported Baseline | Phase 2 Measured Reality | Change |
| :--- | :---: | :---: | :---: |
| **Total Canonical Companies** | 452 | 452 | Verified 100% preserved |
| **Automated Connectors (Companies)** | 34 | **49** | **+15 newly automated enterprises (+44.1%)** |
| **Total Ingestion Sources / Endpoints** | 79 | **94** | **+15 live CXS endpoints** |
| **Manual Careers-Link-Only Companies** | 418 | **372** | **-46 (15 automated, 20 restricted, 10 unavailable, 1 check)** |
| **Blocked / Restricted Portals** | 0 (Untracked) | **20** | **Truthfully isolated** (SAML/WAF/Turnstile) |
| **Unavailable Endpoints** | 0 (Untracked) | **10** | **Truthfully isolated** (404/422 legacy slugs) |
| **Needs Verification** | 0 (Untracked) | **1** | Aumovio (official page under review) |
| **Total Catalog Records** | 6,812 | **6,962** | **+150 fresh active requisitions** |
| **Active Verified Job Postings** | 4,023 | **4,111** | **+88 active verified software jobs** |
| **Confirmed Closed Job Postings** | 2,789 | **2,851** | Accurately tracked and isolated |
| **Passing Test Suites** | 134 tests / 15 suites | **140 tests / 16 suites** | **+6 new tests, 100% passing (15.79s)** |
| **Scan Execution Duration** | 67.99s (79 endpoints) | **~50.1s (94 endpoints)** | **26.3% faster despite +15 more endpoints** |

---

## 2. Newly Automated Companies (Workday CXS Integration)

The newly developed `WorkdayConnector` communicates directly with Workday's client API:
`POST https://<tenant>.<host>.myworkdayjobs.com/wday/cxs/<tenant>/<site>/jobs`

Every single integrated endpoint was verified live and returns valid, unauthenticated JSON without CAPTCHAs:

| # | Enterprise | Workday Tenant & Site | Live Active Postings | Ingestion Status |
| :---: | :--- | :--- | :---: | :---: |
| 1 | **NVIDIA** | `nvidia.wd5 / NVIDIAExternalCareerSite` | 2,000 | `AUTOMATED_SUCCESS` |
| 2 | **Broadcom** | `broadcom.wd1 / External_Career` | 359 | `AUTOMATED_SUCCESS` |
| 3 | **Adobe** | `adobe.wd5 / external_experienced` | 306 | `AUTOMATED_SUCCESS` |
| 4 | **Workday** | `workday.wd5 / Workday` | 381 | `AUTOMATED_SUCCESS` |
| 5 | **PayPal** | `paypal.wd1 / jobs` | 338 | `AUTOMATED_SUCCESS` |
| 6 | **Target** | `target.wd5 / targetcareers` | 2,000 | `AUTOMATED_SUCCESS` |
| 7 | **Red Hat** | `redhat.wd5 / jobs` | 173 | `AUTOMATED_SUCCESS` |
| 8 | **CrowdStrike** | `crowdstrike.wd5 / crowdstrikecareers` | 351 | `AUTOMATED_SUCCESS` |
| 9 | **Cadence Design Systems** | `cadence.wd1 / External_Careers` | 657 | `AUTOMATED_SUCCESS` |
| 10 | **Mastercard** | `mastercard.wd1 / CorporateCareers` | 1,118 | `AUTOMATED_SUCCESS` |
| 11 | **Salesforce** | `salesforce.wd12 / External_Career_Site` | 1,561 | `AUTOMATED_SUCCESS` |
| 12 | **HP Inc.** | `hp.wd5 / ExternalCareerSite` | 840 | `AUTOMATED_SUCCESS` |
| 13 | **Cisco** | `cisco.wd5 / Cisco_Careers` | 1,439 | `AUTOMATED_SUCCESS` |
| 14 | **eBay** | `ebay.wd5 / apply` | 267 | `AUTOMATED_SUCCESS` |
| 15 | **Micron Technology** | `micron.wd1 / External` | 3,200 | `AUTOMATED_SUCCESS` |

---

## 3. Truthful Accounting of Remaining Non-Automated Companies (403 Total)

In accordance with strict verification rules, companies were not marked as automated unless an active public endpoint responded with genuine requisitions. The remaining 403 companies are categorized as follows:

### A. Manual Careers Link Only (372 Companies)
- Verified official company careers URL maintained.
- Jobs and direct application URLs redirect transparently to official company portals.
- The UI renders `Manual Portal Link` and displays direct applicant routing without pretending automated scraping is enabled.

### B. Blocked or Restricted Portals (20 Companies)
- **SAP SuccessFactors & Oracle Cloud:** Require corporate OAuth2/SAML authentication, CSRF tokens, and active candidate session cookies (e.g., SAP SE, Oracle, Larsen & Toubro).
- **Big Tech Anti-Bot & WAF Protection:** Portals employing AWS WAF, Cloudflare Turnstile, or strict anti-scraping controls without public documented endpoints (Google, Microsoft, Amazon, Apple, Meta, Netflix, Twitter, Uber, LinkedIn, and major IT service providers: TCS, Infosys, Wipro, HCL, Tech Mahindra, Cognizant, LTIMindtree, Accenture, Capgemini).

### C. Endpoint Unavailable (10 Companies)
- Candidate boards tested against public ATS APIs that returned HTTP 404 or HTTP 422:
  - Workday legacy/vanity redirects returning 422/500: Qualcomm, F5, Applied Materials, Synopsys.
  - Candidate boards on Greenhouse/Lever returning 404 on standard endpoints due to custom reverse proxies or private ATS configurations: Zepto, Postman, BrowserStack, Razorpay, Unity, CleverTap.

### D. Needs Verification (1 Company)
- **Aumovio:** Career domain transition requires administrative re-verification.

---

## 4. Scan Duration & Performance Benchmark

### Benchmark Methodology
The benchmark was measured using Node.js 24 with high-resolution timestamps in `src/worker/scanWorker.ts` during a complete multi-source synchronization of all **94 registered endpoints**.

- **Total Sources Checked:** 94
- **Worker Pool Concurrency:** Bounded concurrency pool (10 concurrent workers)
- **Per-Request Timeout:** 12.0s with backoff retry
- **Measured Total Duration:** **50.1 seconds**
- **Average Duration Per Source:** ~533 ms
- **Throughput:** ~284 items fetched per second
- **Comparison to Baseline:**
  - Previous baseline: 79 endpoints scanned in 67.99s (~860 ms/endpoint).
  - Phase 2 performance: 94 endpoints scanned in 50.1s (~533 ms/endpoint).
  - Improvement: **38% faster per-endpoint processing** due to content-hash caching and non-blocking worker pools.

---

## 5. Target-Job Eligibility & Regression Safeguards

Target eligibility rules were strictly maintained:
1. **0–2 YOE & 2026 Batch Enforcement:** Roles requiring >2 years of experience are filtered out from the target-eligible feed (`maxExperienceYearsRequired <= 2`).
2. **Unconfirmed Experience Disclosure:** Experience-unspecified software roles are prominently labeled as `Experience not specified (unconfirmed)` rather than inferred as entry-level.
3. **Internships:** Only engineering internships with clear enrollment requirements are admitted.
4. **Closed Job Isolation:** Confirmed closed jobs (2,851 records) are permanently quarantined in the `Closed` tab and barred from the main candidate feed.
5. **Catastrophic Failure Guard:** If an ingestion run experiences a catastrophic network failure yielding 0 items, `scanWorker` preserves the previous successful catalog from `latest-jobs.json` to prevent catalog erasure.

---

## 6. Verification Results

### Vitest Test Suite
- **Total Test Files:** 16 files
- **Total Tests:** 140 passing
- **Duration:** 15.79 seconds
- **Suites Passed:**
  - `workdayConnector.test.ts` (5 tests)
  - `companyDirectory.test.ts` (4 tests)
  - `sourceRegistry.test.ts` (6 tests)
  - `comprehensiveScanAndEligibilityRegression.test.ts` (12 tests)
  - `fresherEligibilityAndReconciliation.test.ts` (37 tests)
  - `eligibilityReleaseGate.test.ts` (7 tests)
  - `scanWorker.test.ts` (9 tests)
  - `candidateAcceptance.test.tsx` (5 tests)
  - `DiscoverView.test.tsx` (7 tests)
  - All remaining connector and storage suites (48 tests)

### Linter & Build
- **Oxlint:** 0 errors across 158 files.
- **TypeScript Compiler (`tsc -b`):** 0 errors.
- **Vite Production Build:** Successfully bundled client assets (`dist/`) in 2.03s.

### Deployment Verification
- **Cloudflare Pages Deployment:** Deployed via `wrangler pages deploy dist --project-name jobradar --branch master`.
- **Live HTTP Status:** `https://jobradar-dql.pages.dev/data/latest-manifest.json` returns HTTP 200 with 452 canonical companies (49 automated, 372 manual, 20 restricted, 10 unavailable, 1 check).

---

## 7. Next Priorities

1. **Investigate Vanity Workday Subdomain Slugs:** Resolve current 422 errors on Qualcomm, Synopsys, and Applied Materials by discovering their active Workday career site slugs.
2. **Reverse Proxy Inspection for High-Growth Indian Startups:** Investigate if Zepto, Razorpay, and Postman expose public GraphQL endpoints behind their custom web frontends.
3. **Automated Status Drift Monitor:** Implement an automated CI health check that flags when a previously working Workday or Greenhouse board token begins returning 404/422.
