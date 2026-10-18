import { describe, it, expect, vi } from 'vitest'
import {
  verifyJobUrl,
  classifyUrlStructure,
  deriveVerificationStatus,
  getLinkActionDescriptor,
} from './urlVerifier'

describe('URL Verification Engine & Data Integrity', () => {
  it('classifies URL structures accurately into exact job, homepage, search, and unreachable', () => {
    expect(classifyUrlStructure('https://careers.google.com/jobs/results/')).toBe('search_results_page')
    expect(classifyUrlStructure('https://www.phonepe.com/careers/')).toBe('careers_homepage')
    expect(classifyUrlStructure('https://job-boards.greenhouse.io/canonical/jobs/8249005')).toBe('exact_job_page')
    expect(classifyUrlStructure('https://hypertrend.dev/careers/frontend')).toBe('unreachable')
    expect(classifyUrlStructure('not-a-valid-url')).toBe('unknown')
  })

  it('confirms genuine direct job URLs via official Greenhouse API when HTTP 200 returned with matching data', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        id: 8249005,
        title: 'Graduate Software Engineer, Open Source and Linux',
        absolute_url: 'https://job-boards.greenhouse.io/canonical/jobs/8249005',
      }),
    })

    const record = await verifyJobUrl('https://job-boards.greenhouse.io/canonical/jobs/8249005', {
      expectedTitle: 'Graduate Software Engineer',
      fetchFn: mockFetch,
    })

    expect(record.httpStatus).toBe(200)
    expect(record.responseType).toBe('success_confirmed')
    expect(record.destinationType).toBe('exact_job_page')
    expect(record.isExactJobConfirmed).toBe(true)
    expect(deriveVerificationStatus(record)).toBe('Verified')

    const descriptor = getLinkActionDescriptor(record.destinationType, 'Verified', false)
    expect(descriptor.label).toBe('Apply on Employer Site')
    expect(descriptor.isEnabled).toBe(true)
  })

  it('detects redirects to generic career homepages and marks them as Needs recheck', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 200,
      url: 'https://example.com/careers/', // redirected from /jobs/123 to /careers/
      text: async () => 'Welcome to our general careers page! Find your role below.',
    })

    const record = await verifyJobUrl('https://example.com/jobs/123', {
      fetchFn: mockFetch,
    })

    expect(record.responseType).toBe('redirect_to_homepage')
    expect(record.destinationType).toBe('careers_homepage')
    expect(record.isExactJobConfirmed).toBe(false)
    expect(deriveVerificationStatus(record)).toBe('Needs recheck')

    const descriptor = getLinkActionDescriptor(record.destinationType, 'Needs recheck', false)
    expect(descriptor.label).toBe('Visit Company Careers')
    expect(descriptor.isEnabled).toBe(true)
  })

  it('detects Soft 404 (HTTP 200 returning generic closed content) and marks Closed', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 200,
      url: 'https://careers.company.com/job/404',
      text: async () => '<html><body><h1>This job is no longer accepting submissions</h1></body></html>',
    })

    const record = await verifyJobUrl('https://careers.company.com/job/404', {
      fetchFn: mockFetch,
    })

    expect(record.httpStatus).toBe(200)
    expect(record.responseType).toBe('soft_404_generic_content')
    expect(deriveVerificationStatus(record)).toBe('Closed')

    const descriptor = getLinkActionDescriptor(record.destinationType, 'Closed', false)
    expect(descriptor.label).toBe('Posting Closed')
    expect(descriptor.isEnabled).toBe(false)
  })

  it('handles confirmed closed listings (HTTP 404/410) and disables the apply action', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 404,
      url: 'https://job-boards.greenhouse.io/canonical/jobs/999999',
      text: async () => '404 Job not found',
    })

    const record = await verifyJobUrl('https://job-boards.greenhouse.io/canonical/jobs/999999', {
      fetchFn: mockFetch,
    })

    expect(record.httpStatus).toBe(404)
    expect(record.responseType).toBe('http_404_not_found')
    expect(deriveVerificationStatus(record)).toBe('Closed')

    const descriptor = getLinkActionDescriptor(record.destinationType, 'Closed', false)
    expect(descriptor.isEnabled).toBe(false)
    expect(descriptor.label).toBe('Posting Closed')
  })

  it('never marks HTTP 403 (bot protection / Cloudflare) as Closed; classifies as Needs recheck', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 403,
      url: 'https://careers.company.com/jobs/protected',
      text: async () => 'Just a moment... Cloudflare security verification required.',
    })

    const record = await verifyJobUrl('https://careers.company.com/jobs/protected', {
      fetchFn: mockFetch,
    })

    expect(record.httpStatus).toBe(403)
    expect(record.responseType).toBe('access_denied_bot_protection')
    expect(deriveVerificationStatus(record)).toBe('Needs recheck')
  })

  it('never marks HTTP 429 (rate limiting) as Closed; classifies as Needs recheck', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 429,
      url: 'https://careers.company.com/jobs/123',
      text: async () => 'Too Many Requests',
    })

    const record = await verifyJobUrl('https://careers.company.com/jobs/123', {
      fetchFn: mockFetch,
    })

    expect(record.httpStatus).toBe(429)
    expect(record.responseType).toBe('rate_limited')
    expect(deriveVerificationStatus(record)).toBe('Needs recheck')
  })

  it('never marks timeouts as Closed; isolates failure gracefully as Needs recheck or Source error', async () => {
    const timeoutErr = new Error('The operation timed out')
    timeoutErr.name = 'TimeoutError'
    const mockFetch = vi.fn().mockRejectedValue(timeoutErr)

    const record = await verifyJobUrl('https://careers.company.com/jobs/timeout', {
      fetchFn: mockFetch,
    })

    expect(record.responseType).toBe('timeout')
    expect(deriveVerificationStatus(record)).toBe('Needs recheck')
  })

  it('handles missing or malformed URLs safely without crashing', async () => {
    const record = await verifyJobUrl('ht!tp://malformed-url')
    expect(record.responseType).toBe('network_error')
    expect(record.destinationType).toBe('unknown')
    expect(record.isExactJobConfirmed).toBe(false)
    expect(deriveVerificationStatus(record)).toBe('Source error')
  })

  it('properly distinguishes sample demo records and prevents representing them as live Verified', async () => {
    const record = await verifyJobUrl('https://careers.google.com/jobs/results/1234567-swe-grad', {
      isSampleData: true,
    })

    expect(record.isSampleData).toBe(true)
    expect(record.responseType).toBe('unverified_demo')
    expect(deriveVerificationStatus(record)).toBe('Needs recheck')

    const descriptor = getLinkActionDescriptor(record.destinationType, 'Needs recheck', true)
    expect(descriptor.badgeText).toBe('Sample Data')
  })
})
