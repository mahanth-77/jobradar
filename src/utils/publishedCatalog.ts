import type { JobListing } from '../types/job'

export type PublishedCatalogState = 'uninitialized' | 'loading' | 'loaded' | 'empty' | 'failed'

const textFields = [
  'sourceId', 'sourceJobId', 'title', 'employer', 'description', 'category',
  'experienceLevel', 'experienceLabel', 'employmentType', 'workArrangement',
  'location', 'remoteEligibility', 'originalSourceUrl', 'employerApplyUrl',
  'destinationType', 'sourceName', 'firstDiscoveredAt', 'lastCheckedAt',
  'lastChangedAt', 'lastVerificationResult',
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

export function isPublishedCatalog(value: unknown): value is JobListing[] {
  if (!Array.isArray(value)) return false
  const ids = new Set<string>()
  for (const job of value) {
    if (!isRecord(job) || typeof job.id !== 'string' || !job.id.trim() || ids.has(job.id) ||
      !textFields.every(field => typeof job[field] === 'string') ||
      (job.verificationStatus !== 'Verified' && job.verificationStatus !== 'Closed') ||
      job.isSampleData !== false || typeof job.isExperienceUnspecified !== 'boolean' ||
      !isStringArray(job.tags) || !isStringArray(job.allowedCountries) ||
      (job.allowedTimezones !== undefined && !isStringArray(job.allowedTimezones)) ||
      !isRecord(job.eligibility) || typeof job.eligibility.summary !== 'string' ||
      typeof job.eligibility.sourceQuote !== 'string' ||
      typeof job.eligibility.accepts2026Grads !== 'boolean' ||
      typeof job.eligibility.acceptsFreshers !== 'boolean') return false
    ids.add(job.id)
  }
  return true
}
