export type IntegrationStatus =
  | 'LIVE_API'
  | 'PARTIAL'
  | 'CAREERS_LINK_ONLY'
  | 'UNAVAILABLE'
  | 'NEEDS_VERIFICATION'

export interface CanonicalCompanyRecord {
  canonicalName: string
  aliases: string[]
  directorySections: string[]
  directoryCategories: string[]
  originalNames: string[]
  careersUrl: string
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
