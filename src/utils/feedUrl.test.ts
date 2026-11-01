import { describe, expect, it, vi } from 'vitest'
import { getFeedUrl } from './feedUrl'

describe('getFeedUrl', () => {
  it('uses the static local feed during development', () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_REMOTE_FEED_BASE_URL', 'https://example.test/data')
    expect(getFeedUrl('latest-jobs.json')).toBe('/data/latest-jobs.json')
    vi.unstubAllEnvs()
  })

  it('uses the configured remote catalog in production', () => {
    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_REMOTE_FEED_BASE_URL', 'https://example.test/data/')
    expect(getFeedUrl('latest-jobs.json')).toBe('https://example.test/data/latest-jobs.json')
    vi.unstubAllEnvs()
  })
})
