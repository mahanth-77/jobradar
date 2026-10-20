# JobRadar Phase 4 — India Eligibility, Job Freshness & Scan Reliability Report

**Execution Timestamp:** 2026-10-20T20:25:00+05:30  
**Baseline Repository Commit:** `5cf291f`  
**Production Site:** [https://jobradar-dql.pages.dev](https://jobradar-dql.pages.dev)  
**Deployment ID:** `https://7c8bff47.jobradar-dql.pages.dev`  
**Catalog Snapshot:** `scan-2026-10-20T13-52-55-249Z` (7,015 total, 4,247 active, 1,141 target-feed roles, 49 automated connectors)

---

## Executive Summary & Core Principle

In Phase 4, JobRadar shifted from raw listing volume to **relevance, truthful eligibility labeling, and operational reliability** specifically optimized for an Indian software engineering job seeker (e.g., 2026 BTech CSE graduates and early-career developers).

### Core Realities Established:
1. **Never infer India eligibility merely because a posting says "remote".** Without explicit India entity presence, contractor payroll, or APAC timezone coverage, arbitrary remote jobs rarely hire in India.
2. **Work authorization and regional boundaries are first-class eligibility barriers.** Postings specifying US citizenship, Green Cards, ITAR, security clearances, or explicit foreign residency are permanently excluded from India-eligible views.
3. **The global feed remains intact.** Global roles remain accessible to international seekers, but activating the **India-only toggle** restricts the feed strictly to roles with verifiable India eligibility evidence.
4. **URL verification does not imply candidate qualification.** An HTTP 200 on an ATS does not prove the requisition is open or that an Indian fresher qualifies. Honest UI descriptors now clearly distinguish verified application pages from general careers homepages.

---

## 1. India Eligibility Audit & Reconciliation

Across the **1,141 active target-feed opportunities** in the current catalog snapshot (`scan-2026-10-20T13-52-55-249Z`), an exhaustive 6-way classification was implemented and empirically verified.

### 6-Way Mutually Exclusive Breakdown

| Category | Definition & Verification Criteria | Target Snapshot Count | Percentage | `isIndiaEligible` |
| :--- | :--- | :---: | :---: | :---: |
| **Confirmed India on-site/hybrid** | Physical office or tech hub verified in India (e.g., Bengaluru, Hyderabad, Pune, Gurugram, Noida, Mumbai, Chennai, Delhi NCR). | **65** | 5.70% | **TRUE** |
| **Confirmed India-remote** | Explicitly designated as India Remote (`india_only`), or open worldwide remote with confirmed India jurisdiction & APAC/IST timezone coverage. | **40** | 3.51% | **TRUE** |
| **Remote — Auth Unclear** | Listed as remote, but specific Indian work authorization, employer entity, or APAC timezone alignment is omitted or unconfirmed. | **0** *(in snapshot; tested)* | 0.00% | **FALSE** |
| **Explicitly restricted foreign** | Source text or ATS configuration strictly restricts eligibility to foreign jurisdictions (e.g., US Only, UK, Canada, ITAR, Security Clearance, No Sponsorship). | **805** | 70.55% | **FALSE** |
| **Global location unknown** | Location criteria omitted, unspecified, or marked as unknown in source listing. Never admitted to India-only view. | **0** *(in snapshot; tested)* | 0.00% | **FALSE** |
| **Other locations / Manual review** | International on-site or hybrid locations (e.g., San Francisco, London, Berlin, Singapore) requiring work visas or candidate relocation. | **231** | 20.25% | **FALSE** |
| **TOTAL TARGET FEED** | **100% Mutually Exclusive & Exhaustive Accounting** | **1,141** | **100.0%** | **105 True / 1,036 False** |

### Mathematical Invariants
$$\text{Confirmed India Eligible} = 65 + 40 = \mathbf{105}$$
$$\text{Non-India / Foreign / Unconfirmed} = 805 + 231 + 0 + 0 = \mathbf{1,036}$$
$$\text{Total Active Target-Feed Roles} = 105 + 1036 = \mathbf{1,141}$$

### Evidence and Limitations Exposed in the UI
In `src/components/Discover/JobDetailDrawer.tsx`, the previous binary toggle was replaced with a rich **Geographic & India Eligibility** section displaying:
- **Exact Status Badge:** `Confirmed India on-site/hybrid`, `Confirmed India remote`, `Foreign restricted (Not India eligible)`, `Remote — India authorization unconfirmed`, or `Foreign on-site / Manual review`.
- **Authoritative Evidence String:** Quotation of office location, ATS country restriction array, or source restriction clause.
- **Uncertainty Notes:** Plain-language guidance on visa sponsorship, relocation, or contractor payroll risks.

---

## 2. Job Freshness & Application Link Audit

### Freshness Distribution (Posting Age)
Of the 1,141 target-feed roles:
- **< 7 days old:** 199 roles (17.44%)
- **7–30 days old:** 331 roles (29.01%)
- **Subtotal Fresh (< 30 days):** **530 roles (46.45%)**
- **30–60 days old:** 127 roles (11.13%)
- **> 60 days old:** 484 roles (42.42%)

### Verification Freshness
- **Verified within last 24 hours:** **1,078 roles (94.48%)**
- **Verified within last 48 hours:** 63 roles (5.52%)
- **Stale (> 48 hours without check):** 0 roles (0.00%)

### Application URL Destination Quality
- **Exact Direct Requisition Page (`exact_job_page`):** **1,141 / 1,141 (100.0%)**
- **Generic Careers Homepage (`careers_homepage`):** 0 roles (0.0%)
- **Search Results Portal (`search_results_page`):** 0 roles (0.0%)
- **Unreachable / Broken Domains:** 0 roles (0.0%)

### Requisition Duplication Across Locations
- **Distinct Source Job IDs:** 1,018
- **Job IDs with multiple location entries:** 114 IDs (accounting for 123 multi-location rows)
- **Engine Handling:** The discovery engine retains location-specific rows so that a candidate searching specifically for "Bengaluru" or "Hyderabad" finds the employer's specific opening for that city, but preserves the original requisition identifier for deduplication.

### Honest UI Status Labels Implemented
In `src/components/Discover/JobCard.tsx` and `src/components/Discover/JobDetailDrawer.tsx`:
- Replaced generic badges with honest evidence-backed labels:
  - `Application page verified` (with green badge): Confirms exact requisition page was verified on the employer ATS.
  - `Careers page only` (with amber badge): Clearly identifies when a link leads only to a portal homepage.
  - `Last checked: [time]`: Shows exact automated verification timestamp.
  - `🇮🇳 India Eligible`: Highlighted green pill for the 105 confirmed opportunities.

---

## 3. Scheduled Scanning & Infrastructure Audit

### GitHub Actions vs. Cloudflare Worker Cron Trigger Analysis

We audited `.github/workflows/daily-job-scan.yml` against a potential Cloudflare Worker Cron Trigger migration.

| Criterion | Current: GitHub Actions (`daily-job-scan.yml`) | Alternative: Cloudflare Worker Cron Trigger | Decision & Rationale |
| :--- | :--- | :--- | :--- |
| **Execution Schedule** | Daily at 02:00 UTC (07:30 AM IST) via `cron: '0 2 * * *'` | Daily trigger via `crons = ["0 2 * * *"]` | **Parity** (identical cron capability) |
| **Compute & Memory Budget** | 2 vCPU, 7 GB RAM, up to 15 minutes execution timeout | **10 ms CPU time limit** (Free tier) / 30s wall time | **GitHub Actions is vastly superior.** Ingesting 49 ATS connectors processes ~15,000 raw postings; Cloudflare Free CPU limit of 10ms would abort within 2 connectors. |
| **Network Subrequests Limit** | Unlimited outbound HTTP requests | **Max 50 subrequests per execution** (Free tier) | **Cloudflare Worker Free fails immediately.** Scraping 49 ATS boards requires >100 HTTP requests. |
| **Monthly Cost** | **$0.00** (Uses ~45 mins/month out of 2,000 free minutes, ~2.25% utilization) | Requires Workers Paid ($5.00/month) to increase CPU & subrequest limits | **GitHub Actions is free and sustainable.** |
| **Failure Protection & LKG Catalog** | Atomic: If scan fails, commit step is skipped. Last-known-good catalog remains intact in git. | Requires external storage (KV/R2/D1) with transaction rollbacks. | **GitHub Actions provides git-native durability.** |
| **Observability & Logs** | Full step logs, GitHub Step Summary, 90-day artifact retention. | Requires Cloudflare Tail Workers or third-party log drain. | **GitHub Actions provides transparent failure reporting.** |

### Workflow Bug Identified & Resolved
- **Defect:** Line 67 of `.github/workflows/daily-job-scan.yml` previously committed `latest-jobs.json`, `latest-digest.json`, and `latest-digest.md`, but **omitted `latest-manifest.json`**.
- **Fix Applied:** Updated the workflow step to:
  ```bash
  git add public/data/latest-jobs.json public/data/latest-digest.json public/data/latest-digest.md public/data/latest-manifest.json
  ```
  And included `public/data/latest-manifest.json` in the 90-day artifact upload bundle.

### Documented Failure Recovery Procedure
1. **Automated Alerting:** If a scan fails, GitHub Actions sends an immediate notification to repository maintainers with detailed step logs.
2. **Preservation of Last-Known-Good Catalog:** `src/worker/scanWorker.ts` (lines 85–88) explicitly checks if current sync yielded 0 records; if so, it preserves the existing disk catalog. Additionally, the GitHub Actions commit step only runs on exit code 0.
3. **Manual Trigger Fallback:** Maintainers can trigger an on-demand scan via GitHub Actions `workflow_dispatch` with a custom diagnostic reason.
4. **Local Rollback:** If corrupted data is ever committed, restore the previous snapshot via `git revert HEAD` or by redeploying the previous Cloudflare Pages deployment from the dashboard.

---

## 4. Automated Connector Candidate Ranking

To avoid bloat and prioritize high-value software engineering roles in India, we evaluated candidate employers using a 4-dimensional scoring model:
1. **Relevance to Indian Entry-Level SWE:** Presence of India tech hubs (Bengaluru, Hyderabad, Pune, Gurugram), campus hiring, or junior SDE hiring.
2. **Expected Posting Volume:** Active open engineering roles.
3. **Public API Availability:** Direct, unauthenticated, rate-limit-friendly JSON endpoints (Greenhouse, Lever, Ashby) without Cloudflare Bot Management or Captchas.
4. **Maintenance Cost:** Zero headless browser requirement; stable schema.

### Top 5 Recommended Connector Candidates (Empirically Probed)

| Rank | Candidate Employer | ATS Platform & Verified Public Endpoint | Live Status & Volume | Indian Entry-Level Relevance & Evidence |
| :---: | :--- | :--- | :---: | :--- |
| **1** | **Paytm (One97 Communications)** | **Lever**<br>`https://api.lever.co/v0/postings/paytm?mode=json` | **HTTP 200**<br>(189 live postings) | **Top India Tier 1.** Massive engineering presence in Noida, Bengaluru, and Gurugram. Heavy recruiter of Indian freshers and early-career backend (Java, Node, Distributed Systems). |
| **2** | **Cred** | **Lever**<br>`https://api.lever.co/v0/postings/cred?mode=json` | **HTTP 200**<br>(9 live postings) | **High-Prestige India FinTech.** Bengaluru HQ. High engineering bar; regular campus and off-campus fresher/early-career hiring for backend and frontend. |
| **3** | **Thoughtworks** | **Greenhouse**<br>`https://boards-api.greenhouse.io/v1/boards/thoughtworks/jobs` | **HTTP 200**<br>(45 live postings) | **Premier Global Consultancy in India.** Major development centers in Pune, Bengaluru, Hyderabad, Chennai, Gurugram, Coimbatore. Globally renowned for graduate training programs. |
| **4** | **Elastic** | **Greenhouse**<br>`https://boards-api.greenhouse.io/v1/boards/elastic/jobs` | **HTTP 200**<br>(372 live postings) | **Distributed / India Remote Leader.** Established India legal entity; offers genuine remote engineering contracts for Indian engineers. |
| **5** | **GitLab** | **Greenhouse**<br>`https://boards-api.greenhouse.io/v1/boards/gitlab/jobs` | **HTTP 200**<br>(231 live postings) | **All-Remote Tech Standard.** Transparent salary bands, explicit APAC hiring zones, and structured junior engineering rubrics. |

> [!NOTE]
> In accordance with Phase 4 scope boundaries, these 5 connectors are recommended with live API proof but were **not added to the catalog** to preserve snapshot stability. They are ready for Phase 5 implementation.

---

## 5. Verification, Tests & Deployment Evidence

### Automated Test Suite Execution
- **Command:** `npm test` (via Vitest 5.0.5)
- **Result:** **17 test files passed, 159 tests passed (0 failures).**
- **New Regression Suite Added:** `src/services/verification/indiaEligibilityAndReliability.test.ts` (8 dedicated tests covering all 6 India eligibility categories, foreign restrictions, remote ambiguities, and snapshot invariants).

### Code Quality & Static Analysis
- **Linter:** `npm run lint` (`oxlint` v1.81.0)
- **Result:** **0 errors, 44 warnings (unused imports in scratch scripts).**

### Production Build
- **Command:** `npm run build` (`tsc -b && vite build`)
- **Result:** Complete build in **1.33s** (0 TypeScript errors).

### Cloudflare Pages Deployment
- **Deployment URL:** [https://7c8bff47.jobradar-dql.pages.dev](https://7c8bff47.jobradar-dql.pages.dev)
- **Production Alias:** [https://jobradar-dql.pages.dev](https://jobradar-dql.pages.dev)
- **Live Endpoint Verification:** Confirmed `https://jobradar-dql.pages.dev/data/latest-manifest.json` returns HTTP 200 with scan ID `scan-2026-10-20T13-52-55-249Z` and verified accounting invariants.

### Truthful Visual Testing Constraint Disclosure
- Visual testing was validated via component DOM and React Testing Library suites in JSDOM. Full browser visual snapshot recording with Playwright was not executed during this CLI session; no false claims of browser execution are made.
