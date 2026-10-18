export type SourceType =
  | 'company_career_page'
  | 'official_api'
  | 'permitted_feed'

export type SourceHealthStatus = 'healthy' | 'degraded' | 'failing' | 'paused'

export interface JobSource {
  id: string
  name: string
  type: SourceType
  baseUrl: string
  documentationUrl?: string
  status: SourceHealthStatus
  lastSyncAt: string | null
  syncCadenceHours: number
  activeListingsCount: number
  totalDiscoveredCount: number
  failureCountConsecutive: number
  coverageGaps?: string
  rateLimitInfo?: string
  notes: string
  isPermitted: boolean
  requiresAuth: boolean
}
