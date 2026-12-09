# Workday request-pressure canary

Use **Measure Workday (artifact only)** to compare `global` and `slow-global` with the same shared cooldown rules. The earlier global and hybrid arms each recorded 16 HTTP 429s in 60 requests. Hybrid remains available for diagnostic use only. The daily scanner uses the production scheduler, and its workflow and worker do not accept a canary policy. The observation has read-only repository permissions and shares the daily scanner's `jobradar-daily-scan` concurrency group. It writes a summary artifact without updating the job catalog, closing jobs, publishing feeds, or deploying. The run uses existing GitHub Actions infrastructure.

## Cohort

All six IDs were checked against the current verified Workday registry. The decision to include each source comes from the [production scanner log](https://github.com/mahanth-77/jobradar/actions/runs/48238339558/job/148078913965) and [published manifest](https://github.com/mahanth-77/jobradar/blob/3219cb6b3103787dced35671411094d1b2e38928/public/data/latest-manifest.json).

| Source | Registry ID | Observed outcome |
| --- | --- | --- |
| NVIDIA | `src-workday-nvidia` | Four first-page 429s |
| Adobe | `src-workday-adobe` | Four first-page 429s |
| Salesforce | `src-workday-salesforce` | Six 200s, then deadline failure across two attempts |
| Postman | `src-workday-postman` | Sixteen 200s, then deadline failure across two attempts |
| Thermo Fisher Scientific | `src-workday-thermo-fisher` | Two 200s, seven 429s, then deadline failure |
| Kyndryl | `src-wd-kyndryl` | Successful empty board |

Both arms must use the same explicit cohort and request budget. The harness accepts one to six distinct IDs from this allowlist and rechecks that each remains verified on the pinned revision. The published six-source comparison uses the complete list above.

## Dispatch after approval

Obtain approval for each arm. Recheck that neither Workday workflow has an active or pending scanner run, and avoid the daily schedule window. The shared group serializes running jobs, and GitHub can replace a pending run when another is queued. Independently launched scanners are outside that group.

1. Visit [Measure Workday (artifact only)](https://github.com/mahanth-77/jobradar/actions/workflows/measure-workday.yml), select **Run workflow**, and choose `master`.
2. Enter the full approved current `master` SHA, a policy (`global` or `slow-global` for this comparison), all six comma-separated cohort IDs, and the agreed integer request budget (1–120). The workflow rejects mismatched SHAs and skips reruns.
3. Wait for completion before starting the other approved arm. Use the same SHA, source IDs, and budget. Pick the order before dispatch and record the time and order with the results.

Equivalent CLI procedure for one approved arm, using a budget of 60 as an example:

```bash
APPROVED_SHA='<full-approved-master-sha>'
COHORT='src-workday-nvidia,src-workday-adobe,src-workday-salesforce,src-workday-postman,src-workday-thermo-fisher,src-wd-kyndryl'
BUDGET=60
POLICY=global
gh workflow run measure-workday.yml --repo mahanth-77/jobradar --ref master \
  -f commit="$APPROVED_SHA" -f policy="$POLICY" -f sources="$COHORT" -f request_budget="$BUDGET"
```

Use `POLICY=slow-global` for the other approved arm. Download `workday-observation-<policy>-<sha>` from each run page or use `gh run download <run-id> --repo mahanth-77/jobradar`. The artifact contains `summary.json` and is retained for seven days. Treat artifacts as public. They contain source IDs, outcome labels, status codes and timings, with no request URLs, credentials, raw headers, job content, or raw error strings.

## Policies and comparison

| Policy | Concurrent fetches | Minimum start interval |
| --- | ---: | ---: |
| `global` | 2 | 250 ms |
| `slow-global` | 1 | 1,000 ms |
| `hybrid` (earlier diagnostic) | 2 | 250 ms |

- **Global and slow-global** apply the production FIFO and full shared cooldown rules inside an isolated scheduler. Only the fetch slot count and minimum spacing differ.
- **Hybrid** applies the full fallback delay to the affected tenant and pauses all new starts for at least one second on a fallback 429. The oldest eligible queued request proceeds when that pause ends. A valid `Retry-After` keeps its existing shared scope and full delay, including jitter. Two distinct tenants returning 429 within ten seconds switch the arm to full shared cooldown for the rest of the run. The switch also promotes outstanding tenant cooldowns to the shared gate.
- Budget is consumed at transport entry across all request kinds and never replenishes. A queued request canceled before starting consumes no budget. Redirects fail in every profile so a redirect cannot start an unbudgeted request. Attempt deadlines, request and source retry limits, pagination, and detail caps keep their production values. A budget-limited source can have a valid listing result with incomplete details. The artifact distinguishes that from a complete source.

The artifact records the active slot and spacing limits. The `rateLimitResponses` array contains one record per HTTP 429 with a one-based request attempt, request category, whether `Retry-After` was present and parsed, and presence flags for `Server`, `Via`, `Retry-After`, `CF-Ray`, and `X-Request-ID`. It stores no header values or response bodies. A header's presence is a clue about the response path and does not identify which system applied the throttle.

Compare completed sources, complete pagination and detail counts, HTTP 429s per start, retries, separate queue and cooldown durations, deadline expirations, and starts per minute. The minute bins start at the first request and omit empty bins. `completed` in the transport summary counts settled fetches, including rejections. Pagination completion requires consistent totals and a matching unique posting count. Details count as complete after successful processing and storage. A source with fallback listing metadata after a detail failure is incomplete even if the listing outcome is successful. Schema v2 omits the legacy cooldown timer and queued-expiration counters. The report also records tenant and shared cooldown activations and the time of any reversion. Neither arm establishes what a request would have returned at a different time or identifies the scope of Workday's throttle. Interpret differences in light of order and time-of-day effects.
