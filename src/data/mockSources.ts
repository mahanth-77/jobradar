import type { JobSource } from '../types/source'
import { EMPLOYER_SOURCE_REGISTRY, convertDefToJobSource } from '../services/registry/sourceRegistry'

/**
 * Standard registry of sources derived directly from the verified
 * employer registry. Every source points to an official, legitimate ATS endpoint.
 */
export const DEMO_SOURCES: JobSource[] = EMPLOYER_SOURCE_REGISTRY.map(convertDefToJobSource)
