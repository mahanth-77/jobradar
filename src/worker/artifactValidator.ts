import * as fs from 'node:fs'
import * as path from 'node:path'

export const APPROVED_FILES = [
  'public/data/latest-jobs.json',
  'public/data/latest-digest.json',
  'public/data/latest-digest.md',
  'public/data/latest-manifest.json',
  'public/data/canonicalCompanyInventory.json',
  'src/data/canonicalCompanyInventory.json',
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
  'public/data/latest-jobs.json': 100,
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

function validateInventory(parsed: unknown, file: string, errors: string[]) {
  if (!Array.isArray(parsed)) {
    errors.push(`Malformed inventory: ${file}`)
    return
  }
  const seen = new Set<string>()
  for (let i = 0; i < parsed.length; i++) {
    const rec = parsed[i]
    if (!rec || typeof rec !== 'object') {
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

function validateJobs(parsed: unknown, file: string, errors: string[]) {
  if (!Array.isArray(parsed)) {
    errors.push(`Malformed jobs feed: ${file}`)
    return
  }
  for (let i = 0; i < parsed.length; i++) {
    const job = parsed[i]
    if (!job || typeof job !== 'object') {
      errors.push(`Malformed job record at index ${i} in ${file}`)
      continue
    }
    const id = (job as Record<string, unknown>).id
    if (typeof id !== 'string' || id.trim() === '') {
      errors.push(`Missing or empty job id at index ${i} in ${file}`)
    }
  }
}

export function validateArtifactDirectory(root: string): ValidationResult {
  const errors: string[] = []

  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    return { ok: false, errors: ['Artifact root is missing or not a directory'] }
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

  for (const file of APPROVED_FILES) {
    const full = path.join(root, file)
    if (!fs.existsSync(full)) continue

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

    if (file.endsWith('.json')) {
      try {
        const text = fs.readFileSync(full, 'utf-8')
        const parsed = JSON.parse(text)
        if (file.includes('canonicalCompanyInventory')) {
          validateInventory(parsed, file, errors)
        } else if (file.endsWith('latest-jobs.json')) {
          validateJobs(parsed, file, errors)
        } else if (typeof parsed !== 'object' || parsed === null) {
          errors.push(`Malformed JSON: ${file}`)
        }
      } catch {
        errors.push(`Invalid JSON: ${file}`)
      }
    }
  }

  if (aggregate > AGGREGATE_SIZE_LIMIT) {
    errors.push(`Aggregate artifact size exceeded: ${aggregate} bytes`)
  }

  const pubInv = path.join(root, 'public/data/canonicalCompanyInventory.json')
  const srcInv = path.join(root, 'src/data/canonicalCompanyInventory.json')
  if (fs.existsSync(pubInv) && fs.existsSync(srcInv)) {
    const a = fs.readFileSync(pubInv)
    const b = fs.readFileSync(srcInv)
    if (!a.equals(b)) {
      errors.push('Inventory copies differ')
    }
  }

  return { ok: errors.length === 0, errors }
}
