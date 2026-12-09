# Career page reconnaissance

The artifact-only worker reads every canonical career URL and associates existing verified registry entries using the production attribution helper. The inventory at the initial implementation contains 452 companies on 450 hostnames, with 149 registry entries, 148 verified. Registry entries can be supplemental and do not translate directly into canonical coverage. The catalog contains 318 custom portals, 86 Workday, 23 Greenhouse, 12 SmartRecruiters, seven Lever, three SAP SuccessFactors, two Ashby and one Oracle Cloud designation. These inventory labels are separate from observed evidence.

Run **Career page reconnaissance (artifact only)** manually from master. Download the JSON evidence and Markdown summary from the workflow run. For a local run, use the repository's Node version, install with `npm ci`, and execute:

```bash
node --import tsx src/worker/careerReconCli.ts ./career-recon-output
```

Supply a new directory. The worker only creates that directory and the two reports. It never calls production discovery, scan storage, registry mutation, or deployment. It does not record a successful ATS scan.

Six workers issue GETs. A hostname receives one in-flight request at a time with a 500 ms gap after completion. Duplicate initial URLs share an observation. The worker validates each hop, follows at most three redirects and never requests an extracted link or retries a failure. Each hop allows ten seconds and 512 KiB of uncompressed HTML/JSON. Compressed or unsupported responses produce no body evidence. A 2xx count measures HTTP status, including pages with insufficient evidence or restriction markers.

Only HTTPS via default port is accepted. All IPv4 DNS answers must be public and the request uses a validated pinned address, with normal hostname-based TLS verification. IP literals, IPv6-only destinations, and unsafe DNS results fail closed. The worker sends no cookies or authentication, loads no subresources, and executes no scripts. It relies on the runner's DNS and operating-system routing. IPv6, browser rendering, robots.txt discovery, and registrable-domain rate grouping are outside this pass. Run only against public career URLs you are authorized to request and honor provider terms. HTTP restrictions and recognizable challenge titles are reported without following up.

Reports retain hostnames and an allowlist of fixed route segments. Other path segments are replaced with placeholders, and query strings and fragments are omitted. This keeps provider route shapes visible while removing free-form tenant slugs, usernames, and identifiers. The worker limits reference counts and retains only generic career titles. No HTML or posting content is saved. Provider matches indicate host or link evidence. A JSON/feed hint still needs endpoint and schema validation. Schema.org JobPosting alone receives a detail-only classification. Truncation and JavaScript rendering can hide signals.

The backlog sorts unregistered provider candidates by direct provider-host observations, company reach and existing connector support. Existing ATS configuration validation is usually the lowest-effort path. Confirm terms, unauthenticated listing access, pagination completeness and closure safety before implementing a new provider. The ranking uses live artifact evidence once an authorized batch has run.

## Report schema version 2

Each company has a primary classification, secondary signals, confidence, a sanitized redirect chain, adapter candidates, and an explicit verification reason. The final URL is the last attempted safe URL. Redirect responses keep their status in the redirect chain. Failed requests and rejected redirect destinations have no top-level status or content type. Unsafe redirect targets are omitted. The worker stops contacting a hostname for the rest of the batch after HTTP 429 or a 503 with Retry-After.

`publicListingsVerified` means the fetched HTTP 200 JSON response itself contained a nonempty job collection with titles and identifiers or suitable HTTPS links. It does not certify completeness, pagination, ownership, or production readiness. HTML link patterns, multiple distinct Schema.org jobs, ATS hosts and links, and script shells remain candidates. A single detail page stays detail-only. The report never adds jobs to the catalog.

The JSON backlog groups reusable evidence by adapter, ranks groups by uncovered company reach with stronger signals as a tiebreaker, and links each group to its company IDs. Individual leads remain available when only one company matches. A matching extraction pattern is an investigation lead and may need provider-specific normalization.
