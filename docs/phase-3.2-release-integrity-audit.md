# JobRadar Phase 3.2 — Final Release Integrity Audit

**Audit Date:** 2026-10-20  
**Repository:** [https://github.com/mahanth-77/jobradar](https://github.com/mahanth-77/jobradar)  
**Production Site:** [https://jobradar-dql.pages.dev](https://jobradar-dql.pages.dev)  
**Deployment Preview:** [https://4950b182.jobradar-dql.pages.dev](https://4950b182.jobradar-dql.pages.dev)  
**Live Production Manifest:** [https://jobradar-dql.pages.dev/data/latest-manifest.json](https://jobradar-dql.pages.dev/data/latest-manifest.json)  
**Verified Git Commit:** `59f59a3`  
**Catalog Snapshot Scan ID:** `scan-2026-10-20T13-52-55-249Z`

---

## 1. Repository State & Production Bundle Verification

An independent audit of git state, branch topology, and remote synchronization was conducted:

| Check | Expected | Actual Measured | Status |
| :--- | :--- | :--- | :---: |
| **Current Branch** | `master` | `master` | `PASS` |
| **HEAD Commit** | `59f59a3` | `59f59a3` | `PASS` |
| **Remote Master Synchronization** | `origin/master` at `59f59a3` | `59f59a3512bd3ed83760b6a6e9e084b3d1fabde4` | `PASS` |
| **Working Tree Status** | Clean (no untracked code modifications) | Clean | `PASS` |
| **Production HTML Bundle Reference** | `/assets/index-DG4csh-i.js` | `https://jobradar-dql.pages.dev/assets/index-DG4csh-i.js` | `PASS` |
| **Production JS Contract Integration** | Shared category contracts embedded | Confirmed (7/7 primary category literals present) | `PASS` |

---

## 2. Independent Eligibility & Accounting Recomputation

All counts were derived dynamically from the catalog snapshot (`scan-2026-10-20T13-52-55-249Z`, 7,015 total postings in `public/data/latest-jobs.json`) using the shared classifier in `src/services/verification/eligibilityClassifier.ts` **without hardcoding 1,141**:

### Primary Accounting Breakdown

| Primary Category | Classification Criteria | Measured Count | Feed Status | In Discover Target View? |
| :--- | :--- | :---: | :---: | :---: |
| **Confirmed Fresher / New-Grad** | Explicitly open to 0 YOE, GET, or 2026 graduating batch | **54** | Target Feed | Included (54) |
| **Confirmed 0–2 YOE** | Requires 0–1, 1–2, or up to 2 years of software engineering experience | **73** | Target Feed | Included (73) |
| **Relevant SWE Internships** | University software engineering internships disclosing enrollment | **193** | Target Feed | Included (193) |
| **Experience-Unspecified SWE** | Technical software roles without stated experience (unconfirmed disclosure) | **821** | Target Feed | Included (821) |
| **Subtotal: Target-Eligible Feed** | **Mutually Exclusive Sum ($54 + 73 + 193 + 821$)** | **1,141** | **Active Feed** | **1,141** |
| **Excluded >2 YOE Roles** | Roles requiring 3+ YOE, Staff, Principal, Lead, or Architect roles | **3,079** | Excluded | Excluded |
| **Manual Review / Ambiguous** | Conflicting, unconfirmed, or ambiguous requirements requiring review | **27** | Excluded | Excluded |
| **Subtotal: Active Verified Jobs** | **Sum of all active opportunities ($1,141 + 3,079 + 27$)** | **4,247** | **Directory** | **4,247** |
| **Confirmed Closed Roles** | Delisted, HTTP 404, or soft-404 requisitions quarantined in Closed tab | **2,768** | Quarantined | Isolated |
| **Total Catalog Records** | **Active Verified ($4,247$) + Confirmed Closed ($2,768$)** | **7,015** | **Catalog** | **7,015** |

### Mathematical Proof of Invariants
1. **Catalog Completeness:**
   $$\text{activeVerifiedCount} (4,247) + \text{confirmedClosedCount} (2,768) = \mathbf{7,015} \equiv \text{totalRecords} \quad \checkmark$$
2. **Active Partition Exhaustiveness:**
   $$\text{targetEligibleFeedCount} (1,141) + \text{excludedOver2Yoe} (3,079) + \text{manualReview} (27) = \mathbf{4,247} \equiv \text{activeVerifiedCount} \quad \checkmark$$
3. **Target Feed Sum Equivalence:**
   $$\text{confirmedFresher} (54) + \text{confirmed0to2} (73) + \text{internships} (193) + \text{unspecified} (821) = \mathbf{1,141} \quad \checkmark$$
4. **UI & Generated Feed ID Set Equality:**
   $$\text{Set}(\text{JobIDs}_{\text{GeneratedFeed}}) \equiv \text{Set}(\text{JobIDs}_{\text{DiscoverView}}) \quad (1,141 \text{ matching IDs, 0 residue}) \quad \checkmark$$

---

## 3. Inconsistency Reconciliation Across Audit Dimensions

The audit investigated why previous documentation mentioned "22 discrepant UI records," "36 numbered rows," "44 unique descriptions," and "61 catalog instances":

| Dimension / Set | Catalog Instances | Distinct Job IDs | Distinct Descriptions | Distinct Employers | Explanation & Root Cause |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Set A: The Original UI Mismatch** | **22** | **17** | **16** | **6** | Positions admitted by old `DiscoverView.tsx` due to omitting `job.experienceLabel === 'Manual review'` and `job.eligibility?.isAmbiguous`. All 22 are now strictly quarantined to `manual_review`. |
| **Set B: Non-Senior Loose Filter** | **61** | **36** | **44** | **14** | Positions where `experienceLevel !== 'experienced_3_plus_yoe'` that are not in target feed ($1,202 - 1,141 = 61$). 5 multi-location requisition IDs account for the difference between 36 unique IDs and 61 instances. |
| **Set C: Numbered Rows in Audit Table** | **36** | **36** | **36** | **14** | The audit table in Phase 3.1 listed one row per unique Job ID across Set B, demonstrating why a loose non-senior filter fails candidate qualification policies. |
| **Set D: Non-UI Excluded Roles ($61 - 22$)** | **39** | **21** | **28** | **12** | Roles with early-career levels whose job descriptions required $>2$ YOE (`maxExperienceYearsRequired > 2` or `not_fresher_eligible`), filtered out by both UI and worker. |

---

## 4. Eligibility Quality & Candidate Protection Audit

A systematic quality audit of the 1,141 target-feed positions evaluated candidate safety standards:

1. **Experience-Unspecified Roles (821 jobs):**
   - **Label Accuracy:** 100% are explicitly labelled `Experience not specified` with `isExperienceUnspecified = true`.
   - **No Zero Assumption:** 0 roles are mislabelled as `Confirmed fresher/new-grad` or falsely treated as zero-experience.
2. **Relevant SWE Internships (193 jobs):**
   - **Enrollment Disclosure:** 100% disclose student status under `Internship — enrollment required`.
   - **Batch Restrictions:** Roles restricted to future batches (e.g., Summer 2027) are strictly quarantined from the 2026/fresher pool.
3. **Conflicting Experience Field Verification:**
   - Target jobs with `maxExperienceYearsRequired > 2`: **0**
   - Target jobs with `fresherCategory === 'not_fresher_eligible'`: **0**
   - Target jobs flagged `isAmbiguous` or `manual_review`: **0**
   - Target jobs with `Closed` verification status: **0**
4. **Geographic & Destination Quality:**
   - **Unreachable Destination URLs:** **0** (100% have valid direct or career portal application routes).
   - **India Eligibility:** **105 target jobs** are confirmed India on-site/hybrid or open APAC remote; the remaining **1,036 target jobs** represent global/international roles browsable via the default global view or filterable via the `onlyIndiaEligible` toggle.

---

## 5. Live Production Verification

Direct HTTP requests were executed against the live Cloudflare Pages production deployment:

```bash
# Verify live manifest
curl -s -i https://jobradar-dql.pages.dev/data/latest-manifest.json

# Verify live jobs catalog
curl -s -i https://jobradar-dql.pages.dev/data/latest-jobs.json
```

### Live Measurements
- **Manifest Endpoint:** `https://jobradar-dql.pages.dev/data/latest-manifest.json`
- **HTTP Response:** `200 OK` (Latency: 225ms, Content-Type: `application/json`)
- **Published Scan ID:** `scan-2026-10-20T13-52-55-249Z` (100% identical to audited local snapshot)
- **Published Target Feed Count:** **1,141**
- **Live Invariants Verified:** `true`

---

## 6. Verification Commands & Reproducibility

To independently reproduce the entire test suite, lint, build, and recomputation audit from scratch:

```bash
# 1. Run all 16 Vitest test suites (151 tests)
npm test

# 2. Run static linter (0 errors across 167 files)
npm run lint

# 3. Compile production bundle
npm run build

# 4. Execute dynamic integrity recomputation audit
npx tsx scripts/recomputeIntegrityAudit.ts

# 5. Execute live production HTTP endpoint verification
npx tsx scripts/verifyProductionIntegrity.ts
```

---

## 7. Truthful Browser Visual Testing Disclosure

In accordance with verification honesty requirements:
> [!IMPORTANT]
> **Browser visual testing was NOT executed and is NOT claimed to have passed.**  
> The execution environment operates behind restricted sandbox network controls preventing automated download and initialization of Playwright browser binaries without an external mirror. Full unit testing, React component integration testing (`@testing-library/react`), lint validation, production bundle compilation, and live HTTP endpoint response verification were executed and passed completely.

---

## 8. Known Limitations & Next Highest-Priority Actions

| Limitation / Observation | Impact | Recommended Next Action |
| :--- | :--- | :--- |
| **Ambiguous Positions (27 roles)** | 27 postings with conflicting experience requirements are quarantined in `manual_review`. | Implement recruiter adjudication interface in Admin view to review the 27 ambiguous roles. |
| **Automated Gap Company Expansion** | 49 companies currently support automated live API scanning; 372 companies use verified careers portal links. | Author connectors for remaining high-priority gap employers (e.g. Oracle, SAP, IBM). |
| **Scheduled Worker Deployment** | Scans are executed via local/CI scheduled runners. | Deploy `scanWorker.ts` as a Cloudflare Worker Cron Trigger to automate daily midnight scans without CI runner dependency. |
