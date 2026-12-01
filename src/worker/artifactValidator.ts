import { auditJobIdentities } from '../services/storage/jobIdentity'
import * as fs from 'node:fs'
import * as path from 'node:path'
import type { JobListing } from '../types/job'
import { fingerprintInventory, inventoryIdentity, isWorkflowIdentity, summarizeEligibility } from './scanSnapshot'
import type { WorkflowIdentity } from './scanSnapshot'

const PUBLIC_INVENTORY = 'public/data/canonicalCompanyInventory.json'
const SOURCE_INVENTORY = 'src/data/canonicalCompanyInventory.json'

export const APPROVED_FILES = [
  'public/data/latest-jobs.json',
  'public/data/latest-digest.json',
  'public/data/latest-digest.md',
  'public/data/latest-manifest.json',
  PUBLIC_INVENTORY,
  SOURCE_INVENTORY,
] as const

export const SIZE_LIMITS: Record<string, number> = {
  'public/data/latest-jobs.json': 50 * 1024 * 1024,
  'public/data/latest-digest.json': 16 * 1024 * 1024,
  'public/data/latest-digest.md': 2 * 1024 * 1024,
  'public/data/latest-manifest.json': 1 * 1024 * 1024,
  'public/data/canonicalCompanyInventory.json': 5 * 1024 * 1024,
  'src/data/canonicalCompanyInventory.json': 5 * 1024 * 1024,
}

// Aggregate ceiling across all six files. Sized above typical daily output
// while still rejecting abusive uploads.
export const AGGREGATE_SIZE_LIMIT = 64 * 1024 * 1024

export const MIN_SIZES: Record<string, number> = {
  'public/data/latest-jobs.json': 2,
  'public/data/latest-digest.json': 10,
  'public/data/latest-digest.md': 10,
  'public/data/latest-manifest.json': 10,
  'public/data/canonicalCompanyInventory.json': 100,
  'src/data/canonicalCompanyInventory.json': 100,
}

export interface ValidationResult {
  ok: boolean
  errors: string[]
}

function isPathSafe(rel: string): boolean {
  if (rel.includes('..') || path.isAbsolute(rel) || rel.includes('\\')) return false
  const normalized = path.normalize(rel).replace(/\\/g, '/')
  return normalized === rel && !normalized.startsWith('/') && !normalized.includes('..')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function validateInventory(parsed: unknown, file: string, errors: string[]) {
  if (!Array.isArray(parsed)) {
    errors.push(`Malformed inventory: ${file}`)
    return
  }
  const seen = new Set<string>()
  for (let i = 0; i < parsed.length; i++) {
    const rec = parsed[i]
    if (!isRecord(rec)) {
      errors.push(`Malformed inventory record at index ${i} in ${file}`)
      continue
    }
    const id = (rec as Record<string, unknown>).id
    const name = (rec as Record<string, unknown>).canonicalName
    if (typeof id !== 'string' || id.trim() === '') {
      errors.push(`Missing or empty inventory id at index ${i} in ${file}`)
      continue
    }
    if (seen.has(id)) {
      errors.push(`Duplicate inventory id: ${id} in ${file}`)
    }
    seen.add(id)
    if (typeof name !== 'string' || name.trim() === '') {
      errors.push(`Missing canonicalName for ${id} in ${file}`)
    }
    const status = (rec as Record<string, unknown>).integrationStatus
    if (status !== undefined && typeof status !== 'string') {
      errors.push(`Invalid integrationStatus for ${id} in ${file}`)
    }
  }
}

const JOB_TEXT_FIELDS = [
  'employer', 'description', 'category', 'experienceLevel', 'experienceLabel',
  'employmentType', 'workArrangement', 'location', 'remoteEligibility', 'originalSourceUrl',
  'employerApplyUrl', 'destinationType', 'sourceName', 'firstDiscoveredAt',
  'lastCheckedAt', 'lastChangedAt', 'lastVerificationResult',
]

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function validateJobs(parsed: unknown, scanId: string, errors: string[]): parsed is JobListing[] {
  if (!Array.isArray(parsed)) {
    errors.push('Malformed jobs feed')
    return false
  }
  for (const [index, job] of parsed.entries()) {
    if (!isRecord(job) || !nonEmptyString(job.id)) {
      errors.push(`Missing or empty job id at index ${index}`)
      return false
    }
    if (!nonEmptyString(job.sourceId) || !nonEmptyString(job.sourceJobId) ||
      !nonEmptyString(job.title) || JOB_TEXT_FIELDS.some(field => typeof job[field] !== 'string') ||
      (job.verificationStatus !== 'Verified' && job.verificationStatus !== 'Closed') ||
      job.isSampleData !== false || typeof job.isExperienceUnspecified !== 'boolean' ||
      !isRecord(job.eligibility) || typeof job.eligibility.summary !== 'string' ||
      typeof job.eligibility.sourceQuote !== 'string' || typeof job.eligibility.accepts2026Grads !== 'boolean' ||
      typeof job.eligibility.acceptsFreshers !== 'boolean' || !isStringArray(job.allowedCountries) ||
      !isStringArray(job.tags) || (job.allowedTimezones !== undefined && !isStringArray(job.allowedTimezones))) {
      errors.push(`Malformed job record at index ${index}`)
      return false
    }
    if (job.scanId !== scanId || job.snapshotVersion !== scanId) {
      errors.push(`Job scan identity mismatch at index ${index}`)
      return false
    }
  }
  return true
}

interface PublicationContext {
  workflow: WorkflowIdentity
  baselineInventory: unknown
}

function validateSnapshot(files: Map<string, unknown>, context: PublicationContext, errors: string[]) {
  const manifest = files.get('public/data/latest-manifest.json')
  if (!isRecord(manifest) || !nonEmptyString(manifest.scanId) || manifest.catalogueVersion !== manifest.scanId ||
    typeof manifest.generatedAt !== 'string' || !Number.isFinite(Date.parse(manifest.generatedAt)) ||
    new Date(manifest.generatedAt).toISOString() !== manifest.generatedAt) {
    errors.push('Invalid manifest scan identity or generation timestamp')
    return
  }

  const provenance = manifest.provenance
  if (!isRecord(provenance) || !isWorkflowIdentity(provenance) ||
    typeof provenance.inventoryBaselineSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(provenance.inventoryBaselineSha256)) {
    errors.push('Missing or malformed manifest provenance')
  } else {
    const { workflow, baselineInventory } = context
    if (provenance.sourceRevision !== workflow.sourceRevision || provenance.workflowRunId !== workflow.workflowRunId ||
      provenance.workflowRunAttempt !== workflow.workflowRunAttempt) {
      errors.push('Manifest provenance does not match this workflow run, attempt, and source revision')
    }
    if (provenance.inventoryBaselineSha256 !== fingerprintInventory(baselineInventory)) {
      errors.push('Canonical inventory baseline changed since the scan or its fingerprint is incorrect')
    }
  }

  const inventory = files.get(SOURCE_INVENTORY) as Record<string, unknown>[]
  const baseline = context.baselineInventory as Record<string, unknown>[]
  if (fingerprintInventory(inventoryIdentity(inventory)) !== fingerprintInventory(inventoryIdentity(baseline))) {
    errors.push('Artifact changed canonical inventory identity')
  }
  if (!isRecord(manifest.directoryAccounting) || manifest.directoryAccounting.totalCanonicalCompanies !== inventory.length) {
    errors.push('Manifest canonical company count does not match inventory')
  }

  const jobs = files.get('public/data/latest-jobs.json')
  if (!validateJobs(jobs, manifest.scanId, errors)) return
  const identities = auditJobIdentities(jobs)
  if (identities.repeatedIdGroups || identities.repeatedSourceKeyGroups) {
    errors.push(`Duplicate or conflicting job identities: ${JSON.stringify(identities)}`)
  }
  const active = jobs.filter(job => job.verificationStatus === 'Verified')
  const closedCount = jobs.length - active.length
  if (manifest.totalRecords !== jobs.length || manifest.activeVerifiedCount !== active.length ||
    manifest.confirmedClosedCount !== closedCount || manifest.unverifiedCount !== 0) {
    errors.push('Manifest record counts do not match jobs feed')
  }

  const digest = files.get('public/data/latest-digest.json')
  const markdown = files.get('public/data/latest-digest.md')
  if (!isRecord(digest) || digest.scanId !== manifest.scanId || digest.generatedAt !== manifest.generatedAt ||
    typeof markdown !== 'string' || !markdown.includes(`**Scan ID:** \`${manifest.scanId}\` | **Generated At:** ${manifest.generatedAt} |`)) {
    errors.push('Digest scan identity does not match manifest')
  } else if (!isRecord(digest.summaryCounts) || digest.summaryCounts.totalActiveJobs !== active.length ||
    digest.summaryCounts.confirmedClosedCount !== closedCount ||
    fingerprintInventory(digest.directoryHealth) !== fingerprintInventory(manifest.directoryAccounting)) {
    errors.push('Digest accounting does not match manifest and jobs feed')
  }

  try {
    const { crossCuttingCohorts, ...counts } = summarizeEligibility(active)
    const accounting = manifest.eligibilityAccounting
    if (!isRecord(accounting) || !isRecord(accounting.crossCuttingCohorts) ||
      Object.entries(counts).some(([key, count]) => accounting[key] !== count) ||
      Object.entries(crossCuttingCohorts).some(([key, count]) =>
        (accounting.crossCuttingCohorts as Record<string, unknown>)[key] !== count) ||
      accounting.confirmedClosed !== closedCount || accounting.invariantsVerified !== true) {
      errors.push('Manifest eligibility accounting does not match jobs feed')
    }
  } catch {
    errors.push('Malformed job eligibility data')
  }
}

export function validateArtifactDirectory(root: string, context: PublicationContext): ValidationResult {
  const errors: string[] = []

  if (!fs.existsSync(root) || !fs.lstatSync(root).isDirectory()) {
    return { ok: false, errors: ['Artifact root is missing or not a regular directory'] }
  }

  const found = new Set<string>()
  let aggregate = 0

  function walk(dir: string, prefix: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name
      const full = path.join(dir, entry.name)

      if (!isPathSafe(rel)) {
        errors.push(`Unsafe path: ${rel}`)
        continue
      }

      if (entry.isSymbolicLink()) {
        errors.push(`Symlink rejected: ${rel}`)
        continue
      }

      if (entry.isDirectory()) {
        walk(full, rel)
        continue
      }

      if (!entry.isFile()) {
        errors.push(`Non-regular entry: ${rel}`)
        continue
      }

      found.add(rel)
    }
  }

  walk(root, '')

  for (const required of APPROVED_FILES) {
    if (!found.has(required)) {
      errors.push(`Missing required file: ${required}`)
    }
  }

  for (const file of found) {
    if (!(APPROVED_FILES as readonly string[]).includes(file)) {
      errors.push(`Unexpected file: ${file}`)
    }
  }

  if (errors.length > 0) return { ok: false, errors }

  for (const file of APPROVED_FILES) {
    const full = path.join(root, file)

    const stat = fs.lstatSync(full)
    if (stat.isSymbolicLink()) {
      errors.push(`Symlink rejected: ${file}`)
      continue
    }
    if (!stat.isFile()) {
      errors.push(`Not a regular file: ${file}`)
      continue
    }

    const size = stat.size
    aggregate += size
    if (size > SIZE_LIMITS[file]) {
      errors.push(`Oversized file: ${file} (${size} bytes)`)
    }
    if (size < MIN_SIZES[file]) {
      errors.push(`Empty or implausibly small file: ${file} (${size} bytes)`)
    }
  }

  if (aggregate > AGGREGATE_SIZE_LIMIT) {
    errors.push(`Aggregate artifact size exceeded: ${aggregate} bytes`)
  }
  if (errors.length > 0) return { ok: false, errors }

  const files = new Map<string, unknown>()
  for (const file of APPROVED_FILES) {
    try {
      const content = fs.readFileSync(path.join(root, file), 'utf-8')
      const parsed: unknown = file.endsWith('.json') ? JSON.parse(content) : content
      if (file.endsWith('canonicalCompanyInventory.json')) validateInventory(parsed, file, errors)
      files.set(file, parsed)
    } catch {
      errors.push(`Invalid JSON or unreadable artifact file: ${file}`)
    }
  }

  if (errors.length > 0) return { ok: false, errors }
  if (!fs.readFileSync(path.join(root, PUBLIC_INVENTORY)).equals(fs.readFileSync(path.join(root, SOURCE_INVENTORY)))) {
    errors.push('Inventory copies differ')
  }
  validateInventory(context.baselineInventory, 'publisher canonical inventory', errors)
  if (errors.length === 0) validateSnapshot(files, context, errors)

  return { ok: errors.length === 0, errors }
}

/** Copy only after all checks succeed. The caller can commit only on success. */
export function stageValidatedArtifact(root: string, checkout: string, workflow: WorkflowIdentity): ValidationResult {
  let baselineInventory: unknown
  try {
    baselineInventory = JSON.parse(fs.readFileSync(path.join(checkout, SOURCE_INVENTORY), 'utf-8'))
    const publicInventory = JSON.parse(fs.readFileSync(path.join(checkout, PUBLIC_INVENTORY), 'utf-8'))
    if (fingerprintInventory(publicInventory) !== fingerprintInventory(baselineInventory)) {
      return { ok: false, errors: ['Publisher inventory copies differ'] }
    }
  } catch {
    return { ok: false, errors: ['Cannot read publisher canonical inventory baseline'] }
  }

  const result = validateArtifactDirectory(root, { workflow, baselineInventory })
  if (!result.ok) return result
  for (const file of APPROVED_FILES) fs.copyFileSync(path.join(root, file), path.join(checkout, file))
  return result
}
