# JobRadar — Software Engineering Job Discovery

> An India-focused software engineering job discovery platform. It finds relevant software jobs across all experience levels and graduation years. Experience and graduation year are metadata and optional filters, not ingestion exclusions.

---

## 1. Product Mission & Engineering Principles

JobRadar reduces noise in software engineering job search without hiding legitimate roles:
- **Zero Fabrication**: Never fabricate a job, salary, eligibility condition, deadline, or application URL.
- **All experience levels**: Internships, graduate programmes, fresher, junior, mid-level, senior, staff, principal, and architect software roles are all in scope. Missing experience is labeled **`Experience not specified`**, never assumed to be fresher.
- **Optional early-career filter**: 2026 graduates and 0–2 YOE roles can be isolated with an explicit filter. That filter is off by default.
- **Geographic & Remote Accuracy**: Distinguishes India-based on-site/hybrid, Remote (Restricted to India), and Remote (Worldwide Eligible). Never claims a remote job is available to Indian applicants unless authoritative source evidence exists.
- **Preserve Provenance**: Direct links to canonical source pages and employer-controlled application portals. No tracking wrappers or affiliate reroutes.
- **Failure Isolation**: Upstream source timeouts or rate limits do not cause jobs to be marked as closed. Sources are monitored independently.

---

## 2. Architecture & Technology Stack

- **Frontend**: React 19, TypeScript, Lucide Icons.
- **Design System**: Vanilla CSS tokens with high-density dark-first theme, responsive drawer, and custom monospace accent typography (`Inter` & `JetBrains Mono`).
- **Build & Dev Tooling**: Vite 8.3, Vitest 5.0, Testing Library.
- **Data & Storage Layer**:
  - Domain models in `src/types/job.ts`, `src/types/source.ts`, `src/types/scan.ts`, and `src/types/application.ts`.
  - Repository interface `IJobRepository` in `src/services/storage/jobRepository.ts`.
  - Documented `LocalStorageJobRepository` for Milestone 1 persistence (bookmarks, application stages, candidate preferences survive page refresh).
  - Source connector adapter contracts in `src/services/connectors/types.ts` decoupling source scrapers from the user interface.
- **Cost Target**: **₹0/month** by leveraging free tiers (Supabase PostgreSQL + GitHub Actions scheduled cron in Milestone 2).

---

## 3. Directory Layout

```
jobradar/
├── src/
│   ├── components/
│   │   ├── Discover/
│   │   │   ├── DiscoverView.tsx        # Search, filters, cards grid, drawer
│   │   │   ├── DiscoverView.test.tsx   # Search & filter tests
│   │   │   ├── JobCard.tsx             # High-density card with integrity badges
│   │   │   └── JobDetailDrawer.tsx     # Full evidence, quote, and JSON inspector
│   │   ├── Layout/
│   │   │   ├── Sidebar.tsx             # Desktop sidebar & mobile drawer
│   │   │   └── TopNavbar.tsx           # Sync metrics & manual scan trigger
│   │   ├── SavedJobs/
│   │   │   └── SavedJobsView.tsx       # Bookmarked jobs & JSON export
│   │   ├── Tracker/
│   │   │   └── TrackerView.tsx         # Kanban board (Saved -> Applied -> Offer)
│   │   ├── Sources/
│   │   │   └── SourcesView.tsx         # Health, cadence, and coverage gaps table
│   │   ├── ScanHistory/
│   │   │   └── ScanHistoryView.tsx     # Ingestion audit trail & error logs
│   │   └── Settings/
│   │       └── SettingsView.tsx        # Candidate preferences & M2 roadmap
│   ├── data/
│   │   ├── mockJobs.ts                 # Explicitly labeled development sample data
│   │   ├── mockSources.ts              # Sources health demonstration data
│   │   └── mockScans.ts                # Scan audit logs demonstration data
│   ├── services/
│   │   ├── connectors/
│   │   │   └── types.ts                # IJobSourceConnector & adapter interface
│   │   ├── storage/
│   │   │   ├── jobRepository.ts        # Storage repository interface & local impl
│   │   │   └── jobRepository.test.ts   # Repository unit tests
│   │   └── verification/
│   │       ├── urlVerifier.ts          # Server/connector level URL verification engine
│   │       └── urlVerifier.test.ts     # Verification & soft-404 unit tests
│   ├── test/
│   │   └── setup.ts                    # Vitest and jest-dom matchers setup
│   ├── types/
│   │   ├── application.ts              # Pipeline and candidate profile types
│   │   ├── job.ts                      # Core job, evidence, and filter types
│   │   ├── scan.ts                     # Ingestion log types
│   │   └── source.ts                   # Source configuration types
│   ├── App.tsx                         # Main dashboard state & tab router
│   ├── index.css                       # Complete design system & tokens
│   └── main.tsx                        # React application entry point
├── .env.example                        # Template for environment variables
├── index.html                          # HTML shell with fonts and metadata
├── package.json                        # Scripts and dependencies
├── tsconfig.json                       # TypeScript project references
├── tsconfig.app.json                   # App TypeScript configuration
└── vite.config.ts                      # Vite & Vitest configuration
```

---

## 4. Getting Started

### Prerequisites
- Node.js (v18+ or v24+ recommended)
- npm or pnpm

### Installation
```bash
# Clone the repository
cd jobradar

# Install dependencies
npm install
```

### Running Locally
```bash
# Start Vite dev server on http://localhost:5173
npm run dev
```

### Running Tests
```bash
# Execute unit and component tests with Vitest
npm test
```

### Production Build
```bash
# Typecheck and compile production bundle
npm run build
```

---

## 5. Milestone 1 Status Checklist

- [x] Project initialized with React 19, TypeScript, Vite, and Vitest.
- [x] Strict domain models for jobs, eligibility evidence, provenance, sources, and scans.
- [x] Responsive layout with command header, desktop sidebar, and candidate profile widget.
- [x] Discover Jobs view with interactive multi-dimensional filters:
  - Search query (title, employer, skills, location).
  - Job categories (SDE, Java Backend, Full-Stack, Frontend, DevOps, SDET, Internships).
  - Experience levels (all levels, including 2026 batch, fresher, 0–2 YOE, 3+ YOE, and `Experience not specified`).
  - Remote eligibility (India Only, Open Worldwide, On-site/Hybrid).
  - Freshness / sorting (Newest, Employer).
- [x] Detail drawer with verbatim eligibility evidence quotes and raw JSON metadata toggle.
- [x] Saved Jobs view with persistent bookmarks, unbookmark action, and JSON export.
- [x] Application Tracker Kanban view with stage movement (Saved, Applied, Interviewing, Offer, Not Selected, Archived) and notes.
- [x] Source Monitoring view with health indicators, sync cadence, and coverage notes.
- [x] Scan History view with audit logs, duration, detected counts, and failure isolation.
- [x] Settings view with candidate profile criteria and data reset.
- [x] Persistence via typed `LocalStorageJobRepository` preventing data loss on refresh.
- [x] Production build passes cleanly with zero TypeScript errors (`tsc -b && vite build`).
- [x] Vitest test suite passes with 100% pass rate (9 tests).

---

## 6. Next Milestone: Database Integration & First Real Job-Source Connector

The immediate next milestone will implement:
1. **Database Integration**: Connect Supabase PostgreSQL instance using Prisma or direct Supabase client, migrating `LocalStorageJobRepository` to a server-backed schema at ₹0 running cost.
2. **First Real Job-Source Connector**: Build a permitted, public connector (such as GitLab's public Greenhouse API or an employer's official RSS/JSON career feed) implementing `IJobSourceConnector`.
3. **Automated Synchronization**: Configure a 24-hour scheduled worker to fetch, deduplicate, and verify listings idempotently.
