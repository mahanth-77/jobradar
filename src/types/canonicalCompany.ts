export type IntegrationStatus =
  | 'AUTOMATED_SUCCESS'
  | 'AUTOMATED_PARTIAL'
  | 'CAREERS_LINK_ONLY'
  | 'BLOCKED_OR_RESTRICTED'
  | 'ENDPOINT_UNAVAILABLE'
  | 'NEEDS_VERIFICATION'
  | 'LIVE_API' // Backward compatibility alias

export type CompanyVerificationStatus = 'Company verified' | 'Needs verification'
export type CareersVerificationStatus = 'Careers page verified' | 'Needs verification'
export type ScanningStatus =
  | 'Automated scanning enabled'
  | 'Manual careers link only'
  | 'Partial scan failure'
  | 'Scan failed'

export interface CanonicalCompanyRecord {
  id: string
  canonicalName: string
  aliases: string[]
  directorySections: string[]
  directoryCategories: string[]
  originalNames: string[]
  officialWebsiteUrl: string
  officialCareersUrl: string
  careersUrl: string // Kept for backwards compatibility
  companyVerificationStatus: CompanyVerificationStatus
  careersVerificationStatus: CareersVerificationStatus
  scanningStatus: ScanningStatus
  verificationEvidence: string
  atsProvider: string
  boardIdentifier?: string
  integrationStatus: IntegrationStatus
  lastSuccessfulScan: string | null
  lastSuccessfulVerification: string | null
  rawPostings: number
  relevantSWEPostings: number
  strictlyEligiblePostings: number
  lastScanError: string | null
  missingReason?: string
}

