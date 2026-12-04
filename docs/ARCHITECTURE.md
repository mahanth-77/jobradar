# Architecture

## Overview

JobRadar is a React frontend that displays software engineering jobs collected by a set of ATS connectors. Jobs are attributed to canonical companies through a source registry. User preferences and bookmarks are stored locally.

## Data flow

1. The source registry defines each automated employer (platform, board token, careers URL, `verifiedWorking`).
2. The canonical company inventory holds one record per company, including integration status and careers URL.
3. The discovery engine invokes the appropriate connector for each verified source.
4. The connector returns job postings and a `retrievalIncomplete` flag when the full board could not be retrieved.
5. Attribution logic maps the scan result to the correct canonical company.
6. Incomplete scans do not close jobs that were absent from the retrieved range.
7. The frontend loads the resulting feed and applies optional filters.

## Connectors

Five connectors are implemented:

| Platform | File |
|----------|------|
| Greenhouse | `src/services/connectors/greenhouseConnector.ts` |
| Workday | `src/services/connectors/workdayConnector.ts` |
| Lever | `src/services/connectors/leverConnector.ts` |
| Ashby | `src/services/connectors/ashbyConnector.ts` |
| SmartRecruiters | `src/services/connectors/smartRecruitersConnector.ts` |

Each connector implements a common interface and returns structured postings with source identifiers.

## Source registry and inventory

- Registry: `src/services/registry/sourceRegistry.ts` (148 entries)
- Inventory: `src/data/canonicalCompanyInventory.json` and `public/data/canonicalCompanyInventory.json` (452 companies, kept byte-identical)

An automated integration is recorded when a source is added to the registry and the corresponding inventory record is updated to `AUTOMATED_SUCCESS`. This configuration step does not imply that a production scan has succeeded.

Browserbase is currently a verified supplemental source: it is registered and scanned, but it is not one of the 452 canonical directory companies. Its scan is therefore reported in supplemental-source metrics and does not increase canonical coverage. Add it to the canonical inventory only through a separately reviewed directory expansion.

## Attribution

`resolveScanAttribution` (in the company coverage module) maps a scan result to a canonical company. It rejects:

- Source IDs that do not exist in the registry
- Sources with `verifiedWorking: false`
- Ambiguous or duplicate mappings

This prevents jobs from being assigned to the wrong company.

## Job classification and eligibility

The eligibility classifier identifies software engineering roles. Experience level and graduation year are recorded as metadata. They are not used to exclude jobs from ingestion. An optional filter can isolate early-career roles, but it is off by default.

## Deduplication

Jobs are identified by a combination of source and external ID. Duplicate postings from the same source are collapsed. Cross-source duplicates are not automatically merged.

## Pagination and retrieval limits

### Workday

The Workday connector uses:

- `PAGE_SIZE = 20`
- `MAX_PAGES = 25`
- Maximum 500 jobs per employer

When the board reports more jobs than this limit, `retrievalIncomplete` is set to true.

### Other connectors

Greenhouse, Lever, Ashby, and SmartRecruiters return their full public boards in a single request under normal conditions. Their completeness is determined by the provider's response, not by a hard page cap.

## Incomplete-scan safeguards

When `retrievalIncomplete` is true:

- The scan is recorded as partial.
- Jobs that were previously seen but are absent from the current incomplete result are not closed.
- Full-sync closure logic is skipped for that source.

This prevents a truncated retrieval from incorrectly marking live jobs as closed.

## Data feeds and deployment

- Static feeds are written under `public/data/`.
- Cloudflare Pages deploys the built frontend from the `master` branch.
- Large feeds may be hosted externally when they exceed the Pages file-size limit.
- The daily scan workflow runs tests, executes the scan worker, commits updated feeds, and redeploys.

## Extension points

- New connectors must implement the existing connector interface and be registered in the discovery engine.
- New companies are added by creating a unique source registry entry and updating both inventory copies.
- Attribution and incomplete-scan tests must be updated when registry or inventory counts change.

### Job freshness and source evidence

| Field | Event |
| --- | --- |
| `firstDiscoveredAt` | JobRadar's first repository insertion when `discoveryRecorded` is true. Updates retain the stored value. Older feeds may contain an ATS date in this field, so the UI shows unknown and new digests omit unproven discovery dates. |
| `originalPostingDate` | Employer publication evidence, such as Greenhouse `first_published` or SmartRecruiters `releasedDate`. Lever creation, Greenhouse modification and relative Workday dates cannot establish original publication. Ashby's `publishedAt` is retained separately as its **last** publication. |
| `lastVerifiedAt` | JobRadar's completion time for a fresh official board retrieval that returned this requisition. It is optional, including on historically Verified jobs. |
| `lastChangedAt` | Insertion or the last observed material update (title, description, status, location or job/application URL). A verification-only refresh preserves this time. |
| `lastCheckedAt` | Legacy processing timestamp. Existing consumers can read it. It supplies no evidence for backfilling discovery or verification. |

A connector explicitly identifies the listing namespace covered by its fresh response. The engine reconciles identities, checks the registered result source and the returned rows, and requires an error-free, nonempty full retrieval on the first attempt. The repository records verification only for observed, nonsample Verified rows. The same complete-board evidence gates absence-based closure within the covered listing namespace. Without that evidence, returned rows can still be ingested and absent rows stay open. Failed and partial scans preserve existing verification history. Missing jobs on partial scans retain their prior status. A fully observed absence may close a job but cannot advance its last positive verification.

Board membership, independent URL-check evidence and application intake are separate observations. A board can list a requisition while its application form is unavailable. A snapshot or feed download carries the recorded evidence forward.
