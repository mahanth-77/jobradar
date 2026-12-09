# Daily directory extraction

The daily scanner previously contacted only verified registry connectors. Stage-one reconnaissance and stage-two ATS verification could describe uncovered boards, but neither sent eligible records to the catalog. The daily job now runs a bounded supplemental retrieval pass after registered connectors finish. It accounts for each canonical company through its existing connector or a career-page retrieval strategy.

## Retrieval and publication

1. Registered sources retain their existing connectors and coverage/closure gate. The manifest exposes whether that gate actually certified the response.
2. Reviewed static sources use a reusable index configuration with an official host, section and field selectors, exact application host and requisition-ID pattern. Tiger Analytics is the first configuration. Its official index contains job-specific Workable links alongside generic-portal links. Exact records pass through the existing role and eligibility classifiers and normal repository upsert. Generic links, unsafe URLs, conflicting duplicates, and unreviewed boards do not enter the supplemental feed.
3. Remaining companies use the public ATS adapters from PR #90, following validated official redirects and documented listing pagination. The scheduled pass allows 16 pages and 12 application details per company by default, with bounded overrides. Empty completeness requires an explicit zero total from a validated contract. Nonempty verified boards remain review candidates until their ownership and production configuration are confirmed.
4. For unresolved ATS pages, the worker inspects same-origin job-detail links and JobPosting JSON-LD. It requires emerging detail evidence to match the canonical employer and exact URL, excludes expired entries, and checks up to three distinct details by default. This strategy reports partial retrieval and does not publish without a reviewed configuration.

The supplemental network pass is capped at eight minutes, uses six board workers, enforces the existing per-host pacing and deferral, and respects the shared TLS, public-DNS, byte and timeout rules. No browser runtime or paid service is added to scheduled scans. The workflow continues on the existing standard GitHub-hosted runner with a 55-minute total budget. No HTML or raw unreviewed records are retained.

The published manifest gains per-company extraction status, redacted mechanism, verified listing count, eligible nonduplicate publishable count, pagination evidence, failure reason, and last successful observation. The existing directory registry counters remain governed by verified source attribution. Supplemental records use a stable exact requisition ID. The pass suppresses exact URLs already owned by another source, and always uses upsert without absence-based closure. A partial index may require separate retirement evidence for stale jobs.

## Live evidence and limitations

On December 9, 2026, Tiger Analytics' [official openings page](https://www.tigeranalytics.com/about-us/current-openings/) exposed 165 rows in its browser DOM, including 155 distinct exact Workable links. A sample of five observed software-role rows was replayed through the extraction and normalization path. This inspection is not proof of whole-board completeness or of release-runner HTTP behavior. The restricted execution environment could not resolve the employer domains through the Node transport, so the live scheduled path remains unverified. The mocked daily snapshot test covers publication and retention following a blocked scan.

Oracle's published documentation marks the candidate-experience requisition REST resource for internal use, so the worker does not call it. iCIMS, SAP SuccessFactors and Taleo remain on the generic official-detail path where accessible, with no guessed provider endpoints. JavaScript-only boards with no supported public data contract, private feeds, blocked pages and unmatched structured data remain review cases. Workday continues through its existing registered connector path.

Run the existing `npm run scan` with `JOBRADAR_DIRECTORY_EXTRACTION=1` to include directory extraction. This is enabled in the scheduled workflow. Use a test output directory through the worker API when validating publication locally.
