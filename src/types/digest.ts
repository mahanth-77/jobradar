
import type { ScanOutcome } from './scan'

export interface JobDigestItem {
  id: string
  sourceJobId: string
  sourceName: string
  title: string
  employer: string
  location: string
  workArrangement: string
  remoteEligibility: string
  allowedCountries?: string[]
  experienceLevel: string
  experienceLabel: string
  isExperienceUnspecified: boolean
  accepts2026Grads: boolean
  applyUrl: string
  discoveredAt?: string
  changeSummary?: string
  closureEvidence?: string
}

export interface DigestSourceSummary {
  sourceId: string
  sourceName: string
  outcome: ScanOutcome
  itemsFetched: number
  validJobsIngested: number
  newJobsAdded: number
  existingJobsUpdated: number
  jobsMarkedClosed: number
  errors: string[]
}

export interface DigestSummaryCounts {
  totalActiveJobs: number
  newlyDiscoveredCount: number
  materiallyChangedCount: number
  confirmedClosedCount: number
  eligible2026FreshersCount: number
  unspecifiedExperienceCount: number
  indiaEligibleCount: number
  sourceFailuresCount: number
}

export interface DirectoryHealthSummary {
  totalCanonicalCompanies: number
  automatedCompanies: number
  automatedSuccesses: number
  automatedPartialFailures: number
  automatedFailures: number
  careersLinkOnly: number
  blockedOrRestricted: number
  endpointUnavailable: number
  needsVerification: number
  supplementalAutomatedSources: number
  nonSuccessfulAutomatedSources: {
    companyName: string
    sourceId?: string
    status: string
    reason: string
  }[]
}

export interface DailyDigest {
  scanId: string
  generatedAt: string
  scanPeriodStart: string
  scanPeriodEnd: string
  overallOutcome: ScanOutcome
  sourcesAudited: DigestSourceSummary[]
  summaryCounts: DigestSummaryCounts
  newlyDiscoveredJobs: JobDigestItem[]
  materiallyChangedJobs: JobDigestItem[]
  confirmedClosedJobs: JobDigestItem[]
  eligible2026Freshers: JobDigestItem[]
  unspecifiedExperienceRoles: JobDigestItem[]
  indiaEligibleRoles: JobDigestItem[]
  sourceFailures: {
    sourceId: string
    sourceName: string
    error: string
  }[]
  directoryHealth?: DirectoryHealthSummary
}
