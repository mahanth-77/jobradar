# JobRadar

An open-source software engineering job discovery platform. It tracks public software engineering opportunities across companies of all sizes, preserving source attribution, eligibility evidence, and incomplete-scan safeguards.

**Try JobRadar:** [Open the live application](https://jobradar-dql.pages.dev).

## What it does

JobRadar maintains a canonical inventory of companies and connects public ATS endpoints through a small set of supported connectors. It collects software engineering roles at all experience levels — internships, graduate programmes, junior, mid-level, senior, staff, principal, and engineering management roles that are genuinely software-related.

Experience level and graduation year are metadata and optional filters. They are not used to exclude jobs from ingestion.

## Current coverage

| Metric | Count |
|--------|------:|
| Canonical companies | 452 |
| Source registry entries | 148 |
| Companies with automated integrations configured | 102 |
| Companies without automated integrations | 350 |

**Snapshot:** The directory and automation counts above are based on the committed production manifest generated on 2026-12-01 (`public/data/latest-manifest.json`) and the source registry. The registry contains 148 entries: 147 are marked `verifiedWorking: true`, and one is unverified and excluded from scanning. The production run audited 147 sources (102 canonical automated sources and 45 supplemental sources). Refresh these figures when the registry or manifest changes; do not treat this table as a live counter.

**Important:** A configured automated integration means a public endpoint has been registered and the connector can attempt to scan it. It does not mean a successful production scan has completed, that every company currently has open jobs, or that the full job board was retrieved. The latest manifest separately reports **39 successful and 63 failed canonical automated scans** (102 total). It also records 45 supplemental automated sources, of which 44 succeeded and one failed. Across all 147 audited sources, 83 succeeded and 64 failed; the overall scan outcome was `partial_failure`. Many Workday boards are currently failing with HTTP 429. Many Workday boards also exceed the connector's retrieval limit.

## Architecture

- **Frontend:** React 19, TypeScript, Vite
- **Connectors:** Greenhouse, Workday, Lever, Ashby, SmartRecruiters
- **Data:** Canonical company inventory (JSON) + source registry (TypeScript)
- **Storage:** LocalStorage for user preferences and bookmarks (Milestone 1)
- **Deployment:** Cloudflare Pages
- **Scheduling:** GitHub Actions daily scan workflow

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for data flow, attribution, pagination limits, and incomplete-scan safeguards.

## Supported connectors

The five connectors currently implemented are:

- Greenhouse
- Workday
- Lever
- Ashby
- SmartRecruiters

No other ATS platforms are supported. Companies using unsupported platforms remain in the inventory as manual careers links.

## Source attribution

Every scan result is attributed to a canonical company through the source registry. The attribution logic rejects:

- Unknown source IDs
- Duplicate source IDs
- Sources marked `verifiedWorking: false`

This prevents jobs from being assigned to the wrong company.

## Workday retrieval limit

The Workday connector retrieves at most 500 jobs per employer (`PAGE_SIZE = 20`, `MAX_PAGES = 25`). When a board reports more jobs than this limit, the scan is marked `retrievalIncomplete`. Incomplete scans do not close jobs that were missing from the retrieved range. This safeguard is intentional and must not be removed.

## Getting started

### Prerequisites

- Node.js 20 or later
- npm

### Installation

```bash
git clone https://github.com/mahanth-77/jobradar.git
cd jobradar
npm ci
```

### Environment

Copy the example file and adjust as needed:

```bash
cp .env.example .env
```

See [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) for every variable, whether it is required, and where it is used.

### Development

```bash
npm run dev
```

### Tests, lint, and build

```bash
npm test
npx tsc -b
npx oxlint
npm run build
```

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for contributor workflows.

## Production deployment

The production site is deployed to Cloudflare Pages from the `master` branch via the `deploy-frontend.yml` workflow. The daily scan workflow (`daily-job-scan.yml`) runs tests, executes the scan worker, and commits updated feed snapshots back to the repository.

The `master` branch is the canonical release branch. Ongoing source verification, connector reliability work, and additional employer discovery are tracked through GitHub issues and pull requests. Merged frontend changes deploy through the frontend workflow; refreshed job feeds are published by the daily scan workflow.

## Known limitations

- Only five ATS platforms are supported.
- Workday boards larger than 500 jobs are retrieved only partially.
- Configured automated sources have not all completed production scans.
- No user authentication or multi-user data is implemented.
- The project is an application, not an npm package (`"private": true`).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md). Do not report vulnerabilities in public issues.

## License

JobRadar is licensed under the Apache License 2.0. See [LICENSE](LICENSE).
