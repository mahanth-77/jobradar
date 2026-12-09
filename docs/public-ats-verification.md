# Second-stage public ATS listing verification

## Baseline and handoff

Master `27890ea476b4e0db258d271c6f444f55ff4f71e4` merged PR #89. Its [reconnaissance run](https://github.com/mahanth-77/jobradar/actions/runs/48347164397) returned 452 distinct canonical companies, 332 HTTP 2xx responses and zero verified listing feeds. The archive SHA-256 was `7f0dcf630af06c0cc255aee75f1a7d3e8e71aa1c7f85e3bfe46b44bc46da793a`. Stage one intentionally redacts provider slugs. Stage two reopens the canonical official URL and derives a documented board only from an exact host and route observed in that request's final URL or in a link/iframe on the page. It never reconstructs a token from a redacted artifact, fetches an embedded script, or selects between conflicting boards.

`sourceRegistry.ts` still requires a maintainer-reviewed registry entry, a board identifier and a supported connector. `DiscoveryEngine.registerDefaultConnectors` only admits verified entries. Production's `ConnectorScanResult.freshListingSourceId` and the full-sync gate in `discoveryEngineCore.ts` protect source verification and absence-based closure. This worker never runs a connector or writes scan state, coverage, feeds or registry data. An enabled source in the report means there is already a verified registry entry attributable to the canonical company. It does not identify a newly observed board as that entry.

## Provider priorities from the artifact

| Provider | Companies with signals | Uncovered candidates | Decision |
|---|---:|---:|---|
| Oracle Cloud | 11 | 11 | Uber, Fortinet and Emerson illustrate the reach. The observed Candidate Experience web links do not establish a documented anonymous listing and pagination contract. |
| Workday | 31 | 7 | Keep the signal for review. Existing CXS traffic and throttling are outside this worker. |
| iCIMS | 6 | 6 | AMD, Booking.com and Arm expose link evidence, including both internal and external boards in one case. Require a public board and listing contract before adding a probe. |
| SAP SuccessFactors | 5 | 5 | Some evidence is only a script or a generic career host. Require public listing and stable ID evidence. |
| Taleo | 3 | 3 | Require an observed listing contract and a way to distinguish company/brand coverage. |
| SmartRecruiters | 4 | 1 | Tietoevry showed a hosted posting link. Verify the documented public offset/total contract and require provider-supplied application URLs. |
| Lever | 2 | 1 | Fi showed a hosted board link. Verify documented global/EU offset behavior through an empty continuation. |
| Greenhouse | 4 | 0 | Verify the documented single response against its total and board-scoped job URLs. |
| Ashby | 1 | 0 | Verify the documented public response with listed jobs, hosted UUIDs and provider application URLs. |
| BambooHR | 1 | 1 | Securonix showed a script reference. A script alone does not authorize a listing probe. |
| Workable | 1 | 1 | Tiger Analytics showed a hosted link. Verify a board-level public listing contract before adding an adapter. |
| Jobvite and Recruitee | 0 | 0 | No matching evidence in this run. |

Counts are per provider and may overlap. These are priorities for obtaining evidence. None of these companies gained a production integration from the artifact.

Provider contracts: [Greenhouse](https://docs.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api), [SmartRecruiters](https://developers.smartrecruiters.com/docs/endpoints).

## Report states

| State | Meaning |
|---|---|
| PROVIDER_DETECTED | Provider evidence exists and no supported board contract could be derived. |
| ENDPOINT_ACCESSIBLE | The listing endpoint returned HTTP 200 without a verified nonempty listing contract. |
| LISTINGS_VERIFIED | A nonempty response satisfied the single-response listing contract. |
| PAGINATION_VERIFIED | An offset sequence reached the documented terminal condition with unique, validated records. |
| INCOMPLETE | A total mismatch, malformed record, duplicate, later-page failure or safety limit prevented completeness. Separate flags show milestones reached before failure. |
| BLOCKED | Access or throttling restrictions prevented the initial verification. |
| UNAVAILABLE | Transport or upstream failed before listing verification. |
| MANUAL_REVIEW | Evidence is absent, ambiguous, unsafe, cancelled or outside the supported route. |

Only complete, currently uncovered results enter the prioritized review list. Application URLs are checked for HTTPS, provider/region, board and job identity. They are neither visited nor written to the artifact. This is URL validation and snapshot completeness under the observed contract, not ownership proof or a guarantee of ongoing coverage. Greenhouse requires an exact total, Ashby requires explicit public listing visibility, Lever requires an empty continuation, and SmartRecruiters requires consistent offset and total. SmartRecruiters may use up to five detail requests for missing application URLs and stays incomplete if more are required.

## Running and safeguards

Run **Public ATS listing verification (artifact only)** manually from master or run locally with `node --import tsx src/worker/atsVerificationCli.ts ./verification-output` using a new directory. The workflow publishes `verification.json` and `summary.md` as Actions artifacts only.

Both stages share the HTTPS transport and per-host request policy. Stage two uses six workers, one in-flight request per host with 500 ms spacing, ten seconds and 512 KiB per request, three career redirects, and at most five listing pages of up to 25 records per paged adapter. Unsafe IPv4, mixed DNS, credentials and secret-like career query keys are rejected. Provider endpoints use only constructed contract parameters. Listing redirects are refused, and a 429 or 503 with Retry-After suspends the host for the rest of the batch without retrying. Hostnames, redacted routes, counts, states and status codes are retained. Payloads, board tokens, titles, job IDs, application URLs and query strings are omitted. IPv6-only destinations and compressed responses are unsupported. Larger boards may need a separately reviewed request budget.
