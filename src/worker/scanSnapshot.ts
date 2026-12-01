import { createHash } from 'node:crypto'
import type { JobListing } from '../types/job'
import {
  classifyPrimaryEligibilityCategory,
  is2026GradEligible,
  isIndiaEligible,
} from '../services/verification/eligibilityClassifier'

export interface WorkflowIdentity {
  sourceRevision: string
  workflowRunId: string
  workflowRunAttempt: string
}

export function isWorkflowIdentity(value: Record<string, unknown>): value is Record<string, unknown> & WorkflowIdentity {
  return typeof value.sourceRevision === 'string' && /^[0-9a-f]{40}$/.test(value.sourceRevision) &&
    typeof value.workflowRunId === 'string' && /^[1-9][0-9]*$/.test(value.workflowRunId) &&
    typeof value.workflowRunAttempt === 'string' && /^[1-9][0-9]*$/.test(value.workflowRunAttempt)
}

export function readWorkflowIdentity(env: NodeJS.ProcessEnv = process.env): WorkflowIdentity | null {
  if (env.GITHUB_ACTIONS !== 'true') return null
  const identity = {
    sourceRevision: env.GITHUB_SHA,
    workflowRunId: env.GITHUB_RUN_ID,
    workflowRunAttempt: env.GITHUB_RUN_ATTEMPT,
  }
  if (!isWorkflowIdentity(identity)) throw new Error('Invalid GitHub Actions scan identity')
  return identity
}

// JSON object key order and formatting are immaterial. Array order is preserved.
export function fingerprintInventory(inventory: unknown): string {
  const canonical = JSON.stringify(inventory, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value
  )
  return createHash('sha256').update(canonical ?? '').digest('hex')
}

export function inventoryIdentity(inventory: Record<string, unknown>[]) {
  return inventory.map(record => {
    if (!['AUTOMATED_SUCCESS', 'AUTOMATED_PARTIAL', 'LIVE_API'].includes(String(record.integrationStatus)) ||
      record.scanningStatus === 'Manual careers link only') return record

    // Only fields written by applyScanMetricsToInventory are excluded or normalized.
    const {
      lastSuccessfulScan: _last, lastScanError: _error, rawPostings: _raw,
      relevantSWEPostings: _relevant, strictlyEligiblePostings: _eligible,
      ...identity
    } = record
    return { ...identity, integrationStatus: 'automated', scanningStatus: 'automated' }
  })
}

export function summarizeEligibility(activeJobs: JobListing[]) {
  const counts = {
    confirmed_fresher_new_grad: 0,
    confirmed_0_to_2_yoe: 0,
    eligible_internship: 0,
    experience_not_specified: 0,
    excluded_over_2_yoe: 0,
    manual_review: 0,
  }
  let confirmed2026Batch = 0
  let indiaEligible = 0
  for (const job of activeJobs) {
    const category = classifyPrimaryEligibilityCategory(job)
    counts[category === 'closed_unavailable' ? 'manual_review' : category]++
    if (is2026GradEligible(job)) confirmed2026Batch++
    if (isIndiaEligible(job)) indiaEligible++
  }
  return {
    targetEligibleFeedCount: counts.confirmed_fresher_new_grad + counts.confirmed_0_to_2_yoe +
      counts.eligible_internship + counts.experience_not_specified,
    confirmedFresherNewGrad: counts.confirmed_fresher_new_grad,
    confirmed0to2Yoe: counts.confirmed_0_to_2_yoe,
    relevantInternships: counts.eligible_internship,
    experienceUnspecified: counts.experience_not_specified,
    excludedOver2Yoe: counts.excluded_over_2_yoe,
    manualReview: counts.manual_review,
    crossCuttingCohorts: { confirmed2026Batch, indiaEligible },
  }
}
