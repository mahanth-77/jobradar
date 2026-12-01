import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { stageValidatedArtifact, APPROVED_FILES } from './artifactValidator'
import { fingerprintInventory, readWorkflowIdentity, summarizeEligibility } from './scanSnapshot'
import { DEMO_JOBS } from '../data/mockJobs'

const workflow = { sourceRevision: 'a'.repeat(40), workflowRunId: '12345', workflowRunAttempt: '2' }
const scanId = 'scan-2026-12-01T13-00-00-000Z'
const generatedAt = '2026-12-01T13:00:00.000Z'
const checkoutFor = (root: string) => path.join(root, '..', 'checkout')

function writeJson(root: string, file: string, data: unknown) {
  fs.writeFileSync(path.join(root, file), JSON.stringify(data))
}

function editJson(root: string, file: string, edit: (data: any) => void) {
  const data = JSON.parse(fs.readFileSync(path.join(root, file), 'utf-8'))
  edit(data)
  writeJson(root, file, data)
}

function stage(root: string, identity = workflow) {
  const checkout = checkoutFor(root)
  const before = APPROVED_FILES.map(file => fs.readFileSync(path.join(checkout, file)))
  const result = stageValidatedArtifact(root, checkout, identity)
  if (!result.ok) {
    expect(APPROVED_FILES.map(file => fs.readFileSync(path.join(checkout, file)))).toEqual(before)
  }
  return result
}

function makeValidArtifact(root: string, inventoryCount = 3, emptyFeed = false) {
  const checkout = checkoutFor(root)
  for (const file of APPROVED_FILES) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.mkdirSync(path.dirname(path.join(checkout, file)), { recursive: true })
    fs.writeFileSync(path.join(checkout, file), 'prior published data')
  }

  const jobs = emptyFeed ? [] : [
    { ...DEMO_JOBS[0], isSampleData: false, id: 'j1', sourceId: 's1', sourceJobId: '1', title: 'SWE', description: '', verificationStatus: 'Verified' as const, scanId, snapshotVersion: scanId },
    { ...DEMO_JOBS[0], isSampleData: false, id: 'j2', sourceId: 's1', sourceJobId: '2', title: 'SWE', description: '', verificationStatus: 'Closed' as const, scanId, snapshotVersion: scanId },
  ]
  const inventory = Array.from({ length: inventoryCount }, (_, i) => ({
    id: `comp-${i}`,
    canonicalName: `Company ${i}`,
    integrationStatus: 'CAREERS_LINK_ONLY',
  }))
  const active = jobs.filter(job => job.verificationStatus === 'Verified')
  const closedCount = jobs.length - active.length
  const directoryAccounting = { totalCanonicalCompanies: inventory.length }
  writeJson(root, APPROVED_FILES[0], jobs)
  writeJson(root, APPROVED_FILES[1], {
    scanId, generatedAt, directoryHealth: directoryAccounting,
    summaryCounts: { totalActiveJobs: active.length, confirmedClosedCount: closedCount },
  })
  fs.writeFileSync(path.join(root, APPROVED_FILES[2]), `# Digest

**Scan ID:** \`${scanId}\` | **Generated At:** ${generatedAt} | **Status:** SUCCESS
`)
  writeJson(root, APPROVED_FILES[3], {
    scanId, generatedAt, catalogueVersion: scanId,
    provenance: { ...workflow, inventoryBaselineSha256: fingerprintInventory(inventory) },
    totalRecords: jobs.length, activeVerifiedCount: active.length, confirmedClosedCount: closedCount, unverifiedCount: 0,
    eligibilityAccounting: { ...summarizeEligibility(active), confirmedClosed: closedCount, invariantsVerified: true },
    directoryAccounting,
  })
  for (const file of [APPROVED_FILES[4], APPROVED_FILES[5]]) {
    writeJson(root, file, inventory)
    writeJson(checkout, file, inventory)
  }
}

describe('artifactValidator', () => {
  let tmp: string

  beforeEach(() => {
    tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-')), 'artifact')
  })

  afterEach(() => {
    fs.rmSync(path.dirname(tmp), { recursive: true, force: true })
  })

  it('accepts a valid complete artifact', () => {
    makeValidArtifact(tmp)
    const result = stage(tmp)
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
  })

  it('accepts a legitimate company count change', () => {
    makeValidArtifact(tmp, 10)
    const result = stage(tmp)
    expect(result.ok).toBe(true)
  })

  it('accepts a valid zero-job feed', () => {
    makeValidArtifact(tmp, 3, true)
    expect(stage(tmp).ok).toBe(true)
  })

  it('takes provenance from Actions and leaves local provenance unset', () => {
    expect(readWorkflowIdentity({})).toBeNull()
    expect(readWorkflowIdentity({
      GITHUB_ACTIONS: 'true', GITHUB_SHA: workflow.sourceRevision,
      GITHUB_RUN_ID: workflow.workflowRunId, GITHUB_RUN_ATTEMPT: workflow.workflowRunAttempt,
    })).toEqual(workflow)
    expect(() => readWorkflowIdentity({ GITHUB_ACTIONS: 'true' })).toThrow('Invalid GitHub Actions scan identity')
  })

  it.each([
    ['sourceRevision', 'abc'],
    ['workflowRunId', '0'],
    ['workflowRunAttempt', '1.5'],
    ['inventoryBaselineSha256', 'bad'],
  ])('rejects malformed provenance field %s before staging', (field, value) => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[3], manifest => { manifest.provenance[field] = value })
    expect(stage(tmp).errors).toContain('Missing or malformed manifest provenance')
  })

  it('rejects missing provenance and a version-only manifest', () => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[3], manifest => { delete manifest.provenance })
    expect(stage(tmp).errors).toContain('Missing or malformed manifest provenance')
    writeJson(tmp, APPROVED_FILES[3], { version: 1 })
    expect(stage(tmp).errors).toContain('Invalid manifest scan identity or generation timestamp')
  })

  it.each([
    { ...workflow, workflowRunId: '12346' },
    { ...workflow, workflowRunAttempt: '3' },
    { ...workflow, sourceRevision: 'b'.repeat(40) },
  ])('rejects provenance from a different workflow context', expected => {
    makeValidArtifact(tmp)
    expect(stage(tmp, expected).errors).toContain('Manifest provenance does not match this workflow run, attempt, and source revision')
  })

  it('rejects a mismatched digest scan ID', () => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[1], digest => { digest.scanId = 'different-scan' })
    expect(stage(tmp).errors).toContain('Digest scan identity does not match manifest')
  })

  it.each(['scanId', 'snapshotVersion'])('rejects a missing job %s when the other field matches', field => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[0], jobs => { delete jobs[0][field] })
    expect(stage(tmp).errors).toContain('Job scan identity mismatch at index 0')
  })

  it.each(['scanId', 'snapshotVersion'])('rejects a null job %s', field => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[0], jobs => { jobs[0][field] = null })
    expect(stage(tmp).errors).toContain('Job scan identity mismatch at index 0')
  })

  it.each(['scanId', 'snapshotVersion'])('rejects a malformed or mismatched job %s', field => {
    for (const value of [123, '', 'different-scan']) {
      makeValidArtifact(tmp)
      editJson(tmp, APPROVED_FILES[0], jobs => { jobs[0][field] = value })
      expect(stage(tmp).errors).toContain('Job scan identity mismatch at index 0')
    }
  })

  it('stages jobs when both scan identity fields match the manifest', () => {
    makeValidArtifact(tmp)
    expect(stage(tmp).ok).toBe(true)
    const jobs = JSON.parse(fs.readFileSync(path.join(checkoutFor(tmp), APPROVED_FILES[0]), 'utf-8'))
    expect(jobs).toEqual([
      expect.objectContaining({ scanId, snapshotVersion: scanId }),
      expect.objectContaining({ scanId, snapshotVersion: scanId }),
    ])
  })

  it.each(['totalRecords', 'activeVerifiedCount', 'confirmedClosedCount'])('rejects incorrect %s', field => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[3], manifest => { manifest[field]++ })
    expect(stage(tmp).errors).toContain('Manifest record counts do not match jobs feed')
  })

  it('rejects an incorrect eligibility breakdown even when the total stays the same', () => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[3], manifest => {
      manifest.eligibilityAccounting.experienceUnspecified--
      manifest.eligibilityAccounting.confirmedFresherNewGrad++
    })
    expect(stage(tmp).errors).toContain('Manifest eligibility accounting does not match jobs feed')
  })

  it('rejects a valid-looking but incorrect baseline fingerprint', () => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[3], manifest => { manifest.provenance.inventoryBaselineSha256 = 'f'.repeat(64) })
    expect(stage(tmp).errors).toContain('Canonical inventory baseline changed since the scan or its fingerprint is incorrect')
  })

  it('hashes canonical JSON consistently across object key order and formatting', () => {
    const formatted = JSON.parse('[ { "name": "A", "id": "a", "nested": { "b": 2, "a": 1 } } ]')
    const compact = [{ id: 'a', nested: { a: 1, b: 2 }, name: 'A' }]
    expect(fingerprintInventory(formatted)).toBe(fingerprintInventory(compact))
  })

  it('rejects changed canonical inventory on the publisher checkout', () => {
    makeValidArtifact(tmp)
    for (const file of APPROVED_FILES.slice(4)) {
      editJson(checkoutFor(tmp), file, inventory => { inventory[0].canonicalName = 'Renamed company' })
    }
    expect(stage(tmp).errors).toContain('Canonical inventory baseline changed since the scan or its fingerprint is incorrect')
  })

  it('accepts scan metrics and automated outcome changes for the same canonical baseline', () => {
    makeValidArtifact(tmp)
    const checkout = checkoutFor(tmp)
    for (const file of APPROVED_FILES.slice(4)) {
      editJson(checkout, file, inventory => {
        Object.assign(inventory[0], { integrationStatus: 'AUTOMATED_SUCCESS', rawPostings: 8 })
      })
      editJson(tmp, file, inventory => {
        Object.assign(inventory[0], { integrationStatus: 'AUTOMATED_PARTIAL', rawPostings: 8, scanningStatus: 'Partial scan failure' })
      })
    }
    const baseline = JSON.parse(fs.readFileSync(path.join(checkout, APPROVED_FILES[5]), 'utf-8'))
    editJson(tmp, APPROVED_FILES[3], manifest => {
      manifest.provenance.inventoryBaselineSha256 = fingerprintInventory(baseline)
    })
    expect(stage(tmp).errors).toEqual([])
  })

  it('rejects matching artifact inventories that alter baseline company identity', () => {
    makeValidArtifact(tmp)
    for (const file of APPROVED_FILES.slice(4)) {
      editJson(tmp, file, inventory => { inventory[0].canonicalName = 'Renamed company' })
    }
    expect(stage(tmp).errors).toContain('Artifact changed canonical inventory identity')
  })

  it('stages valid data on a checkout with intervening code-only changes', () => {
    makeValidArtifact(tmp)
    const unrelatedFile = path.join(checkoutFor(tmp), 'README.md')
    fs.writeFileSync(unrelatedFile, 'newer code-only checkout')
    expect(stage(tmp).errors).toEqual([])
    expect(fs.readFileSync(unrelatedFile, 'utf-8')).toBe('newer code-only checkout')
    for (const file of APPROVED_FILES) {
      expect(fs.readFileSync(path.join(checkoutFor(tmp), file))).toEqual(fs.readFileSync(path.join(tmp, file)))
    }
  })

  it('rejects a missing required file', () => {
    makeValidArtifact(tmp)
    fs.unlinkSync(path.join(tmp, 'public/data/latest-jobs.json'))
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Missing required file'))).toBe(true)
  })

  it('rejects an additional unexpected file', () => {
    makeValidArtifact(tmp)
    fs.writeFileSync(path.join(tmp, 'public/data/extra.json'), '{}')
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Unexpected file'))).toBe(true)
  })

  it('rejects invalid JSON', () => {
    makeValidArtifact(tmp)
    fs.writeFileSync(path.join(tmp, 'public/data/latest-jobs.json'), '{not json')
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Invalid JSON'))).toBe(true)
  })

  it('rejects inventory with duplicate IDs', () => {
    makeValidArtifact(tmp)
    const inv = [
      { id: 'comp-1', canonicalName: 'A', integrationStatus: 'CAREERS_LINK_ONLY' },
      { id: 'comp-1', canonicalName: 'B', integrationStatus: 'CAREERS_LINK_ONLY' },
    ]
    const text = JSON.stringify(inv)
    fs.writeFileSync(path.join(tmp, 'public/data/canonicalCompanyInventory.json'), text)
    fs.writeFileSync(path.join(tmp, 'src/data/canonicalCompanyInventory.json'), text)
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Duplicate inventory id'))).toBe(true)
  })

  it('rejects inventory with missing id', () => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[4], inventory => { delete inventory[0].id })
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Missing or empty inventory id'))).toBe(true)
  })

  it('rejects differing inventory copies', () => {
    makeValidArtifact(tmp)
    const inv = JSON.parse(fs.readFileSync(path.join(tmp, 'src/data/canonicalCompanyInventory.json'), 'utf-8'))
    inv[0].canonicalName = 'CHANGED'
    fs.writeFileSync(path.join(tmp, 'src/data/canonicalCompanyInventory.json'), JSON.stringify(inv))
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Inventory copies differ'))).toBe(true)
  })

  it('rejects jobs with missing ids', () => {
    makeValidArtifact(tmp)
    fs.writeFileSync(path.join(tmp, 'public/data/latest-jobs.json'), JSON.stringify([{ title: 'No ID' }, { id: '' }]))
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Missing or empty job id'))).toBe(true)
  })

  it.each(['id', 'sourceJobId'])('rejects repeated %s with conflicting evidence before staging', field => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[0], jobs => {
      jobs[1][field] = jobs[0][field]
      jobs[1].originalSourceUrl = 'https://example.com/conflicting-job'
    })
    expect(stage(tmp).errors.join(' ')).toContain('Duplicate or conflicting job identities')
  })

  it('rejects malformed job records even when their identity and counts match', () => {
    makeValidArtifact(tmp)
    editJson(tmp, APPROVED_FILES[0], jobs => { jobs[0].tags = {} })
    expect(stage(tmp).errors).toContain('Malformed job record at index 0')
  })

  it('rejects non-array jobs feed', () => {
    makeValidArtifact(tmp)
    fs.writeFileSync(path.join(tmp, 'public/data/latest-jobs.json'), JSON.stringify({ not: 'an array' }))
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Malformed jobs feed'))).toBe(true)
  })

  it('rejects an oversized file', () => {
    makeValidArtifact(tmp)
    const big = Buffer.alloc(3 * 1024 * 1024, 'x')
    fs.writeFileSync(path.join(tmp, 'public/data/latest-digest.md'), big)
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Oversized file'))).toBe(true)
  })

  it('rejects aggregate size overflow', () => {
    makeValidArtifact(tmp)
    fs.truncateSync(path.join(tmp, APPROVED_FILES[0]), 50 * 1024 * 1024)
    fs.truncateSync(path.join(tmp, APPROVED_FILES[1]), 16 * 1024 * 1024)
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Aggregate artifact size exceeded'))).toBe(true)
  })

  it('rejects empty critical output', () => {
    makeValidArtifact(tmp)
    fs.writeFileSync(path.join(tmp, 'public/data/latest-jobs.json'), '')
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('implausibly small'))).toBe(true)
  })

  it('rejects path traversal entry', () => {
    makeValidArtifact(tmp)
    // Create a directory entry whose name contains traversal when joined
    const evilDir = path.join(tmp, 'public', '..evil')
    fs.mkdirSync(evilDir, { recursive: true })
    fs.writeFileSync(path.join(evilDir, 'file.json'), '{}')
    const result = stage(tmp)
    // The walker will see public/..evil/file.json which is safe as a name,
    // but it is unexpected. A true traversal is rejected by isPathSafe.
    expect(result.ok).toBe(false)
  })

  it('rejects a backslash path entry', () => {
    makeValidArtifact(tmp)
    fs.writeFileSync(path.join(tmp, 'bad\\path'), 'x')
    expect(stage(tmp).errors).toContain('Unsafe path: bad\\path')
  })

  it('rejects a symlink', () => {
    makeValidArtifact(tmp)
    const target = path.join(tmp, 'public/data/latest-jobs.json')
    const link = path.join(tmp, 'public/data/link.json')
    fs.symlinkSync(target, link)
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Symlink'))).toBe(true)
  })

  it('rejects an unexpected nested directory', () => {
    makeValidArtifact(tmp)
    const nested = path.join(tmp, 'unexpected', 'nested', 'file.txt')
    fs.mkdirSync(path.dirname(nested), { recursive: true })
    fs.writeFileSync(nested, 'x')
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Unexpected file'))).toBe(true)
  })

  it('rejects Markdown that exceeds the size limit', () => {
    makeValidArtifact(tmp)
    fs.writeFileSync(path.join(tmp, 'public/data/latest-digest.md'), 'x'.repeat(2 * 1024 * 1024 + 1))
    const result = stage(tmp)
    expect(result.ok).toBe(false)
    expect(result.errors.some(e => e.includes('Oversized file'))).toBe(true)
  })
})
