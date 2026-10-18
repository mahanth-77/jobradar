import type { JobListing } from './job'

export type ApplicationStage =
  | 'saved'
  | 'applied'
  | 'interviewing'
  | 'offer'
  | 'rejected'
  | 'archived'

export interface JobApplication {
  id: string
  jobId: string
  job: JobListing
  stage: ApplicationStage
  savedAt: string
  appliedAt?: string
  interviewDates?: string[]
  notes: string
  salaryExpectation?: string
  nextFollowUpDate?: string
  updatedAt: string
}

export interface CandidatePreferences {
  targetGraduationYear: number // e.g. 2026
  currentExperienceYears: number // e.g. 0
  primaryRoles: string[]
  preferredLocations: string[]
  allowWorldwideRemote: boolean
  highlightFreshersOnly: boolean
}
