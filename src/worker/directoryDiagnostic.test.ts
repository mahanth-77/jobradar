// @vitest-environment node
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { runDirectoryDiagnostic } from './directoryDiagnostic'
import { extractDirectory } from './directoryExtraction/run'

vi.mock('../services/connectors/discoveryEngine', () => { throw new Error('registered sync dependency loaded') })
vi.mock('../services/storage/jobRepository', () => { throw new Error('job repository dependency loaded') })
vi.mock('./scanWorker', () => { throw new Error('production worker dependency loaded') })

const outputs: string[] = []
async function options() {
  const output = await mkdtemp(join(tmpdir(), 'directory-diagnostic-'))
  outputs.push(output)
  return { output, sha: 'a'.repeat(40), ids: ['comp-foundever'] }
}
afterEach(async () => { await Promise.all(outputs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))) })

it.each(['failed', 'timed_out'])('writes a sanitized artifact when extraction is %s', async status => {
  const config = await options()
  const extract = vi.fn<typeof extractDirectory>()
  if (status === 'failed') extract.mockRejectedValue(new Error('credential=unredacted-fixture'))
  else extract.mockImplementation(() => new Promise(() => {}))
  const result = await runDirectoryDiagnostic({ ...config, timeoutMs: 10 }, extract)
  expect(result).toMatchObject({ status, verifiedJobs: 0, unknownAttempts: ['comp-foundever'] })
  expect(await readFile(join(config.output, 'diagnostic.json'), 'utf8')).not.toContain('unredacted-fixture')
  expect(await readFile(join(config.output, 'summary.md'), 'utf8')).toContain('No jobs were published.')
  expect(extract.mock.calls[0][2].signal?.aborted).toBe(true)
})

it('uses the real extractor, excludes failed details, and resumes diagnostic manifest progress', async () => {
  const config = await options()
  const scope = '/go/India/100/'
  const title = 'Junior Backend Engineer'
  const posting = (id: number) => '/job/Junior-Backend-Engineer/' + id + '/'
  const detailIds: number[] = []
  const html = (body: string, status = 200) => ({ body, status, contentType: 'text/html' })
  let block = true
  let malformed = true
  const extract: typeof extractDirectory = (targets, scans, opts) => {
    expect(scans).toEqual([])
    expect(targets.map(target => target.id)).toEqual(['comp-foundever'])
    return extractDirectory(targets, scans, { ...opts, hostGap: 0, transport: async url => {
      if (url.pathname === '/') return html('<link rel="stylesheet" href="//rmkcdn.successfactors.com/fixture/site.css"><a href="' + scope + '">India</a>')
      if (url.pathname === scope) return html(`<span class="paginationLabel">Results 1 – 2 of ${malformed ? 3 : 2}</span>
        <table id="searchresults">${[101, 102].map(id => `<tr class="data-row"><td><a class="jobTitle-link" href="${posting(id)}">${title}</a></td></tr>`).join('')}</table>`)
      const id = Number(url.pathname.split('/').at(-2))
      detailIds.push(id)
      if (block && id === 102) throw Object.assign(new Error('token=private-fixture'), { code: 'ECONNRESET' })
      return html(`<link rel="canonical" href="${posting(id)}"><div itemscope itemtype="http://schema.org/JobPosting">
        <meta itemprop="hiringOrganization" content="Foundever"><span itemprop="title">${title}</span>
        <a class="dialogApplyBtn" href="/talentcommunity/apply/${id}/">Apply</a></div>`)
    } })
  }
  const incomplete = await runDirectoryDiagnostic(config, extract)
  expect(incomplete.verifiedJobs).toBe(0)
  expect(detailIds).toEqual([])
  malformed = false
  const first = await runDirectoryDiagnostic(config, extract)
  expect(first.directoryExtraction[0]).toMatchObject({ listingIndexComplete: true, pendingDetails: 1, publishable: 1,
    failure: { phase: 'detail', reason: 'connection_reset' } })
  const raw = await readFile(join(config.output, 'diagnostic.json'), 'utf8')
  expect(raw).not.toMatch(/private-fixture|talentcommunity\/apply/)
  block = false
  const second = await runDirectoryDiagnostic({ ...config, prior: JSON.parse(raw) }, extract)
  expect(second.directoryExtraction[0]).toMatchObject({ pendingDetails: 0, detailsAttempted: 1, publishable: 1 })
  expect(detailIds).toEqual([101, 102, 102])
})
