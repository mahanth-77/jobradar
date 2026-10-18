export type JobCategory =
  | 'software_engineer'
  | 'java_backend'
  | 'backend_developer'
  | 'fullstack_developer'
  | 'frontend_developer'
  | 'mobile_engineer'
  | 'devops_platform'
  | 'sdet_qa_automation'
  | 'internship_graduate_program'

export type ExperienceLevel =
  | '2026_graduate'
  | 'fresher_0_yoe'
  | '0_to_1_yoe'
  | '1_to_2_yoe'
  | 'experience_not_specified'

export type EmploymentType =
  | 'full_time'
  | 'internship'
  | 'graduate_program'
  | 'apprenticeship'

export type WorkArrangement =
  | 'on_site'
  | 'hybrid'
  | 'remote'

export type RemoteEligibility =
  | 'india_only'
  | 'open_worldwide'
  | 'restricted_regions'
  | 'not_remote'

export type VerificationStatus =
  | 'Verified'
  | 'Needs recheck'
  | 'Closed'
  | 'Source error'

export interface SalaryEvidence {
  currency: string
  min?: number
  max?: number
  period: 'year' | 'month' | 'hour'
  rawText: string
}

export interface EligibilityEvidence {
  summary: string
  sourceQuote: string
  accepts2026Grads: boolean
  acceptsFreshers: boolean
  maxExperienceYearsRequired?: number
  degreeRestrictions?: string[]
}

export interface JobListing {
  id: string
  sourceJobId: string
  title: string
  employer: string
  description: string
  category: JobCategory
  
  // Experience classification
  experienceLevel: ExperienceLevel
  experienceLabel: string // e.g. "2026 Batch Eligible", "0-1 YOE", "Experience not specified"
  isExperienceUnspecified: boolean
  eligibility: EligibilityEvidence
  
  // Employment & Arrangement
  employmentType: EmploymentType
  workArrangement: WorkArrangement
  location: string
  remoteEligibility: RemoteEligibility
  allowedCountries: string[]
  allowedTimezones?: string[]
  
  // Verified values (evidence backed only)
  salary?: SalaryEvidence
  deadline?: string // ISO timestamp
  
  // Provenance & URLs (never overwrite original with tracking)
  originalSourceUrl: string
  employerApplyUrl: string
  sourceName: string
  sourceId: string
  
  // Timestamps (ISO)
  firstDiscoveredAt: string
  lastCheckedAt: string
  lastChangedAt: string
  
  // Verification lifecycle
  verificationStatus: VerificationStatus
  lastVerificationResult: string
  closureEvidence?: string
  uncertaintyNotes?: string
  
  // Attributes & Metadata
  tags: string[]
  rawMetadata?: Record<string, unknown>
}

export interface JobFilterState {
  searchQuery: string
  categories: JobCategory[]
  experienceLevels: ExperienceLevel[]
  employmentTypes: EmploymentType[]
  workArrangements: WorkArrangement[]
  remoteEligibilities: RemoteEligibility[]
  verificationStatuses: VerificationStatus[]
  onlyIndiaEligible: boolean
  only2026OrFresher: boolean
  postedWithinDays?: number
  sortBy: 'discovered_desc' | 'discovered_asc' | 'deadline_asc' | 'employer_asc'
}
