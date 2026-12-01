# Phase 2 Reliability and Release Verification

**Verification date:** 2026-12-01  
**Repository:** [mahanth-77/jobradar](https://github.com/mahanth-77/jobradar)  
**Production site:** [https://jobradar-dql.pages.dev](https://jobradar-dql.pages.dev)  
**Canonical directory baseline:** 452 companies  
**Post-fix source revision:** `af90405a6271765468f35bb1820b3ed9e1cdce03`  
**Production feed commit:** [`3cfc4cf3956176480dbfd8baa75974055a491f3a`](https://github.com/mahanth-77/jobradar/commit/3cfc4cf3956176480dbfd8baa75974055a491f3a)

## Executive summary

The December 1 post-identity-fix production run verified that the daily scan can publish a catalog with unique job identities while preserving last-known-good records for failed sources. The scan, artifact validation, feed commit, production build, and Cloudflare Pages deployment all completed.

The scan outcome was **`partial_failure`**, not full source success. Workday HTTP 429 responses and other source failures remain visible and are not represented as successful retrievals.

This report records the verified Phase 2 reliability and release evidence for the 452-company canonical baseline. It does not claim that every company has an automated integration, that every source is healthy, or that Workday throttling has been resolved.

## 1. Changes covered by this verification

The production run included the following merged safeguards:

- **PR #23:** SmartRecruiters malformed or contradictory listing responses cannot falsely close previously verified jobs.
- **PR #24:** Workday fetch attempts have bounded cancellation and deadline handling.
- **PR #25:** SmartRecruiters large-board pagination and partial-retrieval safety are tested without increasing the existing 60-page × 100-posting limit.
- **PR #26:** Sony Europe Workday contradictory totals no longer cause false closure.
- **PR #27:** Workday `Retry-After` parsing and timer handling are hardened.
- **PR #28:** SmartRecruiters cancellation propagates through listing and detail retrieval.
- **PR #33:** Job repository indexing remains correct across mixed inserts and updates.
- **PR #34:** Incomplete retrieval is classified as partial or failed; only successful scans advance successful-scan timestamps; per-source outcomes are validated.
- **PR #35:** Scan provenance and snapshot consistency are checked before publication.
- **PR #36:** Daily scan worker timeout increased from 15 to 45 minutes; publisher timeout remains 10 minutes.
- **PR #38:** Job identities are derived and reconciled using source, requisition, and URL evidence; publication rejects duplicate generated IDs or source/requisition keys.

PR #38 merged at `af90405a6271765468f35bb1820b3ed9e1cdce03`. Its exact-head validation reported 426 tests passing, with typecheck, lint, production build, and full-history secret scan passing.

## 2. Production run and provenance

[GitHub Actions run #46688305568](https://github.com/mahanth-77/jobradar/actions/runs/46688305568) was manually dispatched against `master`.

| Provenance field | Verified value |
|---|---|
| Workflow run | [46688305568](https://github.com/mahanth-77/jobradar/actions/runs/46688305568) |
| Scanner source revision | `af90405a6271765468f35bb1820b3ed9e1cdce03` |
| Run attempt | `1` |
| Resulting feed commit | [`3cfc4cf3956176480dbfd8baa75974055a491f3a`](https://github.com/mahanth-77/jobradar/commit/3cfc4cf3956176480dbfd8baa75974055a491f3a) |
| Scan job | Success |
| Artifact validation and publication job | Success |
| Production build | Success |
| Cloudflare Pages deployment step | Success |

The workflow success means the pipeline completed its steps. It does **not** mean every source scan succeeded; the manifest outcome below is the source-health result.

## 3. Job identity integrity

The pre-fix production artifact from [run #46679597906](https://github.com/mahanth-77/jobradar/actions/runs/46679597906) contained 19,573 rows and 11,124 distinct IDs. It had 5,167 repeated-ID groups, 8,449 extra rows, and 193 repeated-ID groups with conflicting title or URL evidence.

PR #38 first replayed that exact captured artifact offline:

| Identity audit | Before reconciliation | After reconciliation |
|---|---:|---:|
| Rows | 19,573 | 11,197 |
| Distinct IDs | 11,124 | 11,197 |
| Repeated-ID groups | 5,167 | 0 |
| Extra rows from repeated IDs | 8,449 | 0 |
| Repeated-ID groups with differing title or URL evidence | 193 | 0 |

This offline replay made no provider requests and did not change production data.

The post-fix production artifact from run #46688305568 was then independently checked:

| Production identity check | Result |
|---|---:|
| Published job records | 11,199 |
| Unique job IDs | 11,199 |
| Duplicate ID groups | 0 |
| Duplicate `(sourceId, sourceJobId)` groups | 0 |
| Publisher identity gate | Passed |

The production count differs from the offline replay because the production run performed a new source scan. The offline replay is the controlled before/after comparison; the production artifact is the subsequent live verification.

## 4. Source coverage and scan outcomes

The scan audited 147 sources: 102 configured canonical automated sources and 45 supplemental automated sources.

### Canonical inventory accounting

| Canonical inventory classification | Count |
|---|---:|
| Canonical companies | 452 |
| Automated integrations configured | 102 |
| Automated successes | 39 |
| Automated failures | 63 |
| Careers-link-only | 324 |
| Blocked or restricted | 20 |
| Endpoint unavailable | 5 |
| Needs verification | 1 |

The canonical outcome counts describe the 102 automated canonical companies; they must not be confused with the 452-company directory size.

### All audited source outcomes

| Source group | Successful | Failed | Total |
|---|---:|---:|---:|
| Canonical automated sources | 39 | 63 | 102 |
| Supplemental automated sources | 44 | 1 | 45 |
| **All audited sources** | **83** | **64** | **147** |

The 64 failures comprised 57 HTTP 429 responses, 6 timeouts, and one Cursor/Ashby HTTP 404. The overall scan outcome was **`partial_failure`**.

A configured integration means the scanner has a registered endpoint to attempt. It is not proof of a successful scan, complete board retrieval, or currently open jobs.

## 5. Failed-source preservation and feed accounting

The post-fix production artifact reported:

| Feed metric | Count |
|---|---:|
| Total records | 11,199 |
| Verified active records | 8,717 |
| Confirmed closed records | 2,482 |
| Records retained from previous scans | 6,514 |
| Valid jobs ingested during this scan | 4,685 |
| New jobs added | 2 |
| Existing jobs updated | 597 |
| Existing jobs reverified unchanged | 4,086 |
| Jobs newly marked closed during this scan | 1 |

There were 4,187 published records associated with the 64 failed sources. **None** of those records had `verificationStatus: Closed`. This is the production evidence that failed sources did not cause their last-known-good records to be closed during this run.

The manifest's eligibility invariants passed. This report does not infer that jobs with unspecified experience are entry-level.

## 6. Known limitations and deferred work

### Workday HTTP 429

Workday provider-side throttling remains unresolved. The isolated observation [run #46652849823](https://github.com/mahanth-77/jobradar/actions/runs/46652849823) previously measured 343 HTTP 429 responses across 401 requests started while checking 63 verified Workday sources. The later production scan still recorded HTTP 429 failures.

The evidence does not establish whether the provider's limit is tenant-, host-, IP-, or service-wide. Do not claim a provider-wide throttle boundary or successful Workday recovery from these observations.

[PR #32](https://github.com/mahanth-77/jobradar/pull/32) was closed without merge after exact-head CI failed. Its proposed retry changes are not in `master`. Further provider-side retry and pacing optimization is deferred as non-blocking contributor work and is outside the Phase 2 exit criteria.

### Workday retrieval ceiling

The Workday connector remains bounded at 25 pages × 20 postings (500 postings per employer). Boards exceeding that limit are marked incomplete; missing jobs from incomplete retrieval must not be treated as confirmed closures.

### Company automation coverage

The 452-company canonical directory is not equivalent to 452 automated sources. At this verification point, 102 canonical companies had configured automated integrations; the rest remain classified by their actual inventory status. Company discovery continues separately under [Issue #9](https://github.com/mahanth-77/jobradar/issues/9).

### Other product limitations

Only five ATS connector families are implemented: Greenhouse, Workday, Lever, Ashby, and SmartRecruiters. Unsupported providers remain careers-link-only unless a supported, verified public endpoint is added. This reliability report does not claim universal ATS coverage.

## 7. Phase 2 release-readiness checklist

- [x] Preserve the 452-company canonical inventory baseline.
- [x] Validate scan provenance against the workflow run and source revision.
- [x] Reject incomplete, missing, duplicate, or unexpected per-source outcomes before publication.
- [x] Preserve last-known-good records when sources fail or retrieval is incomplete.
- [x] Reconcile the pre-fix duplicate-identity artifact and add a publication identity gate.
- [x] Verify the post-fix production feed has unique job IDs and unique source/requisition keys.
- [x] Verify failed-source records were not marked closed in the post-fix production scan.
- [x] Verify the production feed commit, build, and Cloudflare Pages deployment completed.
- [x] Record unresolved Workday throttling and other limitations without misrepresenting source health.
- [x] Keep the independent company-discovery workstream in [Issue #9](https://github.com/mahanth-77/jobradar).

**Phase 2 reliability and release verification for the 452-company baseline is complete against the documented exit criteria.** This does not mean every source is healthy or every company is automated. Workday HTTP 429 remediation remains deferred contributor work. Company discovery continues independently; the 452-company baseline is not a ceiling.

## 8. Primary evidence

- [PR #23 — SmartRecruiters missing/null content protection](https://github.com/mahanth-77/jobradar/pull/23)
- [PR #24 — Workday cancellation and deadlines](https://github.com/mahanth-77/jobradar/pull/24)
- [PR #25 — SmartRecruiters large-board safety tests](https://github.com/mahanth-77/jobradar/pull/25)
- [PR #26 — Sony Europe Workday contradictory totals](https://github.com/mahanth-77/jobradar/pull/26)
- [PR #27 — Workday Retry-After and timer hardening](https://github.com/mahanth-77/jobradar/pull/27)
- [PR #28 — SmartRecruiters cancellation](https://github.com/mahanth-77/jobradar/pull/28)
- [PR #33 — Job repository indexing](https://github.com/mahanth-77/jobradar/pull/33)
- [PR #34 — Scan outcome classification and completeness](https://github.com/mahanth-77/jobradar/pull/34)
- [PR #35 — Scan provenance and publication validation](https://github.com/mahanth-77/jobradar/pull/35)
- [PR #36 — Daily scan worker timeout](https://github.com/mahanth-77/jobradar/pull/36)
- [PR #38 — Job identity reconciliation and publication gate](https://github.com/mahanth-77/jobradar/pull/38)
- [Pre-fix production scan #46679597906](https://github.com/mahanth-77/jobradar/actions/runs/46679597906)
- [Post-fix production scan #46688305568](https://github.com/mahanth-77/jobradar/actions/runs/46688305568)
- [Published feed commit](https://github.com/mahanth-77/jobradar/commit/3cfc4cf3956176480dbfd8baa75974055a491f3a)
