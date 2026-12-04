# Development

## Prerequisites

- Node.js 20 or later
- npm

## Setup

```bash
git clone https://github.com/mahanth-77/jobradar.git
cd jobradar
npm ci
cp .env.example .env
```

## Local development

```bash
npm run dev
```

The development server starts on the default Vite port.

## Commands

| Command | Purpose |
|---------|---------|
| `npm test` | Run the full Vitest suite |
| `npx tsc -b` | Typecheck |
| `npx oxlint` | Lint |
| `npm run build` | Production build |
| `npm run scan` | Run the scan worker locally |

## Adding a company source

1. Confirm the company exists exactly once in the canonical inventory.
2. Confirm no existing source already covers it.
3. Verify the public ATS endpoint with a bounded, unauthenticated request.
4. Add one unique source entry to `src/services/registry/sourceRegistry.ts` using the existing schema.
5. Update the corresponding inventory record in both JSON copies (`scanningStatus`, `integrationStatus`, `missingReason`).
6. Keep both inventory files byte-identical.
7. Add a focused test that exercises the real registry and inventory.
8. Update count assertions that genuinely change.
9. Run the full test suite, typecheck, lint, and build.

Do not fabricate endpoint evidence or job counts.

## Adding or modifying a connector

1. Implement the existing connector interface.
2. Add unit tests for request format, response parsing, and pagination.
3. Register the connector in the discovery engine.
4. Document any retrieval limits and incomplete-scan behavior.
5. Do not weaken existing incomplete-scan safeguards.

## Testing attribution and incomplete scans

Focused tests for new sources should:

- Load the real registry and inventory.
- Assert exact configuration (platform, board token, careers URL).
- Confirm unique source IDs.
- Call `resolveScanAttribution` and verify canonical company resolution.
- Confirm that `verifiedWorking: false` causes rejection.
- Confirm inventory copies remain byte-identical.

Incomplete-scan tests should confirm that jobs missing from a partial retrieval are not closed.

## Branch and pull request expectations

- Work on a feature branch.
- Keep changes focused.
- Ensure tests, typecheck, lint, and build pass before opening a pull request.
- Do not commit secrets or `.env` files.

### Testing job freshness

Use mocked board responses and a controlled clock. Exercise the connector, discovery engine and repository together, then render legacy and current rows in both Discover views. A new connector can ingest jobs without opting in to verification. Set `freshListingSourceId` only for the live listing namespace its response actually covers.

Greenhouse, Lever and Ashby read a whole-board endpoint. Validate the response shape, any supplied count and explicit partial-response or next-page indicators. SmartRecruiters and Workday also reconcile per-query or per-board unique identities with provider totals. Keep existing request limits. An unconsumed page, malformed listing, reported error or known cached board cannot refresh verification. Explicit throttling, an engine retry or failed optional detail work also withholds the timestamp. A cached description can enrich a job independently observed on a fresh board. No extra request is needed to establish board membership.

The clock belongs to JobRadar. Replaying a feed must preserve its evidence and must never initialize missing historical dates. Mocked tests exercise these decisions; they cannot detect an upstream server silently serving stale or truncated data without indicating it.

Ashby's public board defines `publishedAt` as the most recent publication. [Provider field reference](https://developers.ashbyhq.com/docs/public-job-posting-api)
