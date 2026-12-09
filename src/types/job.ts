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
  | 'experienced_3_plus_yoe'
  | 'experience_not_specified'

export type FresherCategory =
  | 'confirmed_fresher_new_grad'
  | 'confirmed_0_to_2_yoe'
  | 'eligible_internship'
  | 'experience_not_specified'
  | 'not_fresher_eligible'

export type EmploymentType =
  | 'full_time'
  | 'internship'
  | 'graduate_program'
  | 'apprenticeship'
  | 'unspecified'

export type WorkArrangement =
  | 'on_site'
  | 'hybrid'
  | 'remote'
  | 'unspecified'

export type RemoteEligibility =
  | 'india_only'
  | 'open_worldwide'
  | 'restricted_regions'
  | 'not_remote'
  | 'unspecified'

export type VerificationStatus =
  | 'Verified'
  | 'Needs recheck'
  | 'Closed'
  | 'Source error'

export type DestinationType =
  | 'exact_job_page'
  | 'careers_homepage'
  | 'search_results_page'
  | 'generic_portal'
  | 'unreachable'
  | 'unknown'

export type VerificationResponseType =
  | 'success_confirmed'
  | 'soft_404_generic_content'
  | 'redirect_to_homepage'
  | 'redirect_to_search'
  | 'http_404_not_found'
  | 'access_denied_bot_protection' // HTTP 403 / Cloudflare
  | 'rate_limited' // HTTP 429
  | 'timeout'
  | 'network_error'
  | 'unverified_demo'

export interface UrlVerificationRecord {
  originalUrl: string
  finalUrl?: string
  checkedAt: string
  httpStatus?: number
  responseType: VerificationResponseType
  destinationType: DestinationType
  isExactJobConfirmed: boolean
  isSampleData: boolean
  uncertaintyNotes?: string
  evidenceDetails: string
}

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
  isAmbiguous?: boolean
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
  fresherCategory?: FresherCategory
  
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
  destinationType: DestinationType // e.g. exact_job_page vs careers_homepage vs search_results_page
  applyDestinationType?: DestinationType
  sourceName: string
  sourceId: string
  isSampleData: boolean // Flag identifying demonstration records vs live verified records
  
  // Timestamps (ISO)
  /** Historical values may be provider dates unless discoveryRecorded is true. */
  firstDiscoveredAt: string
  discoveryRecorded?: true
  /** Successful fresh official board observation. Independent of URL checks. */
  lastVerifiedAt?: string
  lastCheckedAt: string
  lastChangedAt: string
  originalPostingDate?: string // ISO timestamp or raw date when provided by ATS feed
  
  // Verification lifecycle
  verificationStatus: VerificationStatus
  lastVerificationResult: string
  verificationRecord?: UrlVerificationRecord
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
  fresherCategories?: FresherCategory[]
  employmentTypes: EmploymentType[]
  workArrangements: WorkArrangement[]
  remoteEligibilities: RemoteEligibility[]
  verificationStatuses: VerificationStatus[]
  onlyIndiaEligible: boolean
  only2026OrFresher: boolean
  only2026Graduates?: boolean
  onlyConfirmedFreshers?: boolean
  onlyZeroToTwoYoe?: boolean
  onlyInternships?: boolean
  onlyUnspecifiedExperience?: boolean
  onlyExactJobPages?: boolean
  postedWithinDays?: number
  sortBy: 'discovered_desc' | 'discovered_asc' | 'deadline_asc' | 'employer_asc'
}
