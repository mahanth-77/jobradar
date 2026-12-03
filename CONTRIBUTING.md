# Contributing to JobRadar

Thank you for your interest in contributing.

## First contribution: start here

You do not need to understand the entire codebase before contributing.

1. Read the [project overview](README.md) and [architecture](docs/ARCHITECTURE.md) to understand the data flow and safety constraints.
2. Check [open issues](https://github.com/mahanth-77/jobradar/issues) for an existing task. If you want to work on a substantial change, comment on the issue first so effort is not duplicated. If no issue describes the work, open one before starting.
3. Choose a contribution with a clear, limited scope. Good starting points include:
   - Correcting or clarifying documentation with a concrete source.
   - Adding a focused test for existing behavior or a reproducible bug.
   - Reproducing a reported bug and documenting exact steps and environment details.
   - Suggesting a company with its official website and careers URL through the company-source issue template.
4. Follow the [development setup](docs/DEVELOPMENT.md), make a focused branch, and run the checks below.
5. Open a pull request describing the problem, the change, how it was tested, and any limitations.

If you are unsure whether a change is in scope, ask in the relevant issue before investing significant time. Do not assume that an issue is assigned to you unless a maintainer confirms it.

## Development setup

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

```bash
npm ci
npm test
npx tsc -b
npx oxlint
npm run build
```

## Branch and pull request expectations

- Create a focused feature branch from the current default branch.
- Keep changes limited to the stated scope.
- Open a pull request with a clear description of what changed and why.
- Include relevant test evidence and disclose anything you could not verify.
- Ensure the CI workflow passes.

## Tests required before submission

- Full Vitest suite (`npm test`)
- Typecheck (`npx tsc -b`)
- Lint (`npx oxlint`)
- Production build (`npm run build`)

For registry or inventory changes, also update focused tests that exercise real data and count assertions that genuinely change.

## Commit conventions

Recent history uses conventional prefixes:

- `feat:` for new sources or features
- `fix:` for bug fixes
- `chore(data):` for automated feed updates

Follow this pattern when practical.

## Connector and company contributions

- To suggest a missing employer, open a **Suggest a company or careers source** issue. An official careers page is enough for a suggestion; maintainers will verify whether a public job endpoint exists.
- For a pull request that adds automated scanning, include evidence for a verified public, unauthenticated endpoint that matches an existing connector.
- Do not fabricate endpoints, job counts, or first-party evidence.
- Do not weaken the Workday 500-job cap or incomplete-scan safeguards.
- Keep both inventory JSON copies byte-identical.
- Do not introduce experience-level or graduation-year ingestion exclusions.

## Changes that need extra care

The following areas can cause incorrect job attribution, false closures, or misleading coverage claims:

- Source registry and canonical inventory updates.
- Connector pagination, retries, and request concurrency.
- Job identity, deduplication, and reconciliation.
- Scan completeness, source status, and publication workflows.

For these changes, explain the failure mode being prevented, add regression tests, and preserve last-known-good jobs whenever retrieval is incomplete. Never bypass provider rate limits, authentication, CAPTCHAs, or anti-bot controls.

## Reporting bugs and proposing features

Use the GitHub issue templates. Do not report security vulnerabilities in public issues; see [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions will be licensed under the Apache License 2.0.
