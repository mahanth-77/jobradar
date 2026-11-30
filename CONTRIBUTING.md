# Contributing to JobRadar

Thank you for your interest in contributing.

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

## Reporting bugs and proposing features

Use the GitHub issue templates. Do not report security vulnerabilities in public issues; see [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions will be licensed under the Apache License 2.0.
