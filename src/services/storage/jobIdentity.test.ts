import { describe, expect, it } from 'vitest'
import { DEMO_JOBS } from '../../data/mockJobs'
import { auditJobIdentities, reconcileJobIdentities, workdayJobIdentity } from './jobIdentity'

const example = {
  ...DEMO_JOBS[0],
  isSampleData: false,
  id: 'legacy-shared-id',
  sourceId: 'src-wd-motorola-solutions',
  sourceJobId: 'Illinois Remote Work',
  lastCheckedAt: '2026-12-01T01:00:00.000Z',
}

describe('reconcileJobIdentities', () => {
  it('recovers both historical Motorola requisitions and collapses only repeated representations', () => {
    const board = 'https://motorolasolutions.wd5.myworkdayjobs.com/en-US/Careers/job/Illinois-Remote-Work/'
    const first = { ...example, originalSourceUrl: board + 'Backend-Engineer_R66537' }
    const second = { ...example, originalSourceUrl: board + 'Systems-Engineer_R65811' }
    const newer = { ...first, title: 'Renamed role', lastCheckedAt: '2026-12-01T02:00:00.000Z' }
    const before = [first, second, newer, second]

    const after = reconcileJobIdentities(before)

    expect(after.map(job => job.sourceJobId)).toEqual(['R66537', 'R65811'])
    expect(after.map(job => job.originalSourceUrl)).toEqual([first.originalSourceUrl, second.originalSourceUrl])
    expect(after[0].title).toBe(newer.title)
    expect(auditJobIdentities(after).repeatedIdGroups).toBe(0)
    expect(reconcileJobIdentities(after)).toEqual(after)
    expect(reconcileJobIdentities([newer, second, first, second])).toEqual(after)
    expect(before[0]).toEqual(first)
  })

  it('uses the full case-sensitive Workday path when there is no recognized requisition suffix', () => {
    const board = 'https://motorolasolutions.wd5.myworkdayjobs.com/en-US/Careers/job/'
    const first = workdayJobIdentity(example.sourceId, board + 'Illinois/Software-Engineer')
    const second = workdayJobIdentity(example.sourceId, board + 'London/Software-Engineer')
    expect(first?.sourceJobId).toContain('/Illinois/')
    expect(second?.id).not.toBe(first?.id)
    expect(workdayJobIdentity('another-source', board + 'Illinois/Software-Engineer')?.id).not.toBe(first?.id)
  })

  it.each([
    ['src-sr-boschgroup', '744000158469290', 'https://jobs.smartrecruiters.com/BoschGroup/744000158469290-ai-developer', 'https://jobs.smartrecruiters.com/boschgroup/744000158469290'],
    ['src-ashby-perplexity', '5fe2b80d-9d59-42bb-90e6-9a0b78d7d403', 'https://jobs.ashbyhq.com/Perplexity/5fe2b80d-9d59-42bb-90e6-9a0b78d7d403', 'https://jobs.ashbyhq.com/perplexity/5fe2b80d-9d59-42bb-90e6-9a0b78d7d403'],
    ['src-greenhouse-gitlab', '8912709002', 'https://job-boards.greenhouse.io/gitlab/jobs/8912709002', 'https://job-boards.greenhouse.io/gitlab/jobs/8912709002'],
  ])('reconciles only proven representations for %s', (sourceId, sourceJobId, firstUrl, secondUrl) => {
    const first = { ...example, sourceId, sourceJobId, originalSourceUrl: firstUrl }
    const same = { ...first, title: 'Updated title', originalSourceUrl: secondUrl, lastCheckedAt: '2026-12-01T02:00:00.000Z' }
    const conflicting = { ...first, originalSourceUrl: secondUrl.replace(sourceJobId, 'unrelated') }
    const otherSource = { ...first, id: 'separate-source-id', sourceId: 'another-source' }
    expect(reconcileJobIdentities([first, same, conflicting, otherSource])).toEqual([same, conflicting, otherSource])
    expect(auditJobIdentities([same, conflicting, otherSource]).conflictingIdGroups).toBe(1)
  })
})
