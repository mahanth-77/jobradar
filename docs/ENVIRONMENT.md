# Environment variables

All variables are optional for local development. Secrets must never be committed.

| Variable | Purpose | Required | Used in |
|----------|---------|----------|---------|
| `VITE_APP_NAME` | Application display name | No | Frontend (unused in current code) |
| `VITE_APP_ENV` | Environment label | No | Frontend |
| `VITE_STORAGE_MODE` | Storage backend selector (`local` or `supabase`) | No | Planned; currently localStorage only |
| `VITE_REMOTE_FEED_BASE_URL` | Base URL for the production job feed when it cannot be served from the Pages bundle | No | `src/utils/feedUrl.ts`; set in deploy and daily-scan workflows |
| `DISCOVERY_SYNC_CADENCE_HOURS` | Intended scan interval | No | Configuration only |
| `CONNECTOR_USER_AGENT` | User-Agent string for connector requests | No | Connector configuration |
| `NODE_ENV` | Runtime environment | No | Set to `production` in the daily scan workflow |
| `GITHUB_STEP_SUMMARY` | GitHub Actions step summary path | No | `src/worker/scanWorker.ts` (Actions only) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token for Pages deployment | Yes in CI | Deploy and daily-scan workflows (secret) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID | Yes in CI | Deploy and daily-scan workflows (secret) |

## Local development

Copy `.env.example` to `.env` and adjust `VITE_REMOTE_FEED_BASE_URL` if you need to point at a specific feed. No secrets are required for local development or tests.

## CI and deployment

The deploy and daily-scan workflows set `VITE_REMOTE_FEED_BASE_URL` and inject `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from GitHub secrets. These secrets are never present in the repository.
