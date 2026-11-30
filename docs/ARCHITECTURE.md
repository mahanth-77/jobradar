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
