import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { DEMO_JOBS } from './data/mockJobs'
import { discoveryEngine } from './services/connectors/discoveryEngine'
import { jobRepository } from './services/storage/jobRepository'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.removeAttribute('data-feed-hydrated')
  localStorage.clear()
})

it('requires confirmation, resets the preferences form and reloads the public feed', async () => {
  await jobRepository.resetPersonalData()
  await jobRepository.updateCandidatePreferences({ targetGraduationYear: 2029 })
  const fetchFeed = vi.fn(async (url: string) => url.endsWith('latest-jobs.json')
    ? Response.json([])
    : new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', fetchFeed)
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  const reset = vi.spyOn(jobRepository, 'resetPersonalData')

  await act(async () => { render(<App />) })
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  const button = screen.getByRole('button', { name: 'Reset personal data' })
  expect(screen.getByDisplayValue('2029')).toBeInTheDocument()
  fetchFeed.mockClear()

  fireEvent.click(button)

  expect(reset).not.toHaveBeenCalled()
  expect(fetchFeed).not.toHaveBeenCalled()
  expect(screen.getByDisplayValue('2029')).toBeInTheDocument()

  await act(async () => { fireEvent.click(button) })

  expect(confirm).toHaveBeenCalledTimes(2)
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/bookmarks, application tracking records, notes, and custom preferences/))
  expect(reset).toHaveBeenCalledTimes(1)
  expect(screen.getByDisplayValue('2026')).toBeInTheDocument()
  expect(screen.queryByDisplayValue('2029')).not.toBeInTheDocument()
  expect(fetchFeed).toHaveBeenCalledWith(expect.stringMatching(/latest-jobs\.json$/), expect.any(Object))
})

const publicJob = { ...DEMO_JOBS[0], employer: 'Published Employer', isSampleData: false }
const localJob = { ...publicJob, id: 'local-job', employer: 'Local Employer' }
const catalogUrl = expect.stringMatching(/latest-jobs\.json$/)
const retryLabel = 'Retry catalog loading'

function mockFeed(...replies: Array<() => Response | Promise<Response>>) {
  const jobsRequest = vi.fn<() => Response | Promise<Response>>()
  for (const reply of replies) jobsRequest.mockImplementationOnce(reply)
  const fetchFeed = vi.fn(async (url: string) => {
    if (url.endsWith('latest-jobs.json')) return jobsRequest()
    if (url.endsWith('latest-digest.json')) return new Response(null, { status: 404 })
    throw new Error(`Unexpected fetch: ${url}`)
  })
  vi.stubGlobal('fetch', fetchFeed)
  return { fetchFeed, jobsRequest }
}

function pendingResponse() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>(done => { resolve = done })
  return { promise, resolve }
}

it('shows published loading on first visit, then renders the catalog without scanning ATS sources', async () => {
  await jobRepository.resetPersonalData()
  const pending = pendingResponse()
  const { fetchFeed } = mockFeed(() => pending.promise)
  const scan = vi.spyOn(discoveryEngine, 'runSync').mockRejectedValue(new Error('Unexpected ATS scan'))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

  render(<App />)
  expect(await screen.findByText('Loading the published job catalog…')).toBeVisible()
  expect(screen.queryByText('0 of 0 roles shown')).not.toBeInTheDocument()
  expect(screen.queryByText('No jobs match your current filters')).not.toBeInTheDocument()
  expect(fetchFeed).toHaveBeenCalledWith(catalogUrl, expect.any(Object))
  expect(scan).not.toHaveBeenCalled()
  expect(confirm).not.toHaveBeenCalled()

  pending.resolve(Response.json([publicJob]))
  expect(await screen.findByText('Published Employer')).toBeVisible()
  expect(screen.queryByText('Loading the published job catalog…')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Operations' }))
  fireEvent.click(screen.getByRole('button', { name: 'Sync All Sources' }))
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/optional scan.*this browser only/))
  expect(scan).not.toHaveBeenCalled()
  confirm.mockReturnValue(true)
  scan.mockResolvedValueOnce({
    timestamp: '2026-12-04T00:00:00Z', scans: [], companyScans: [],
    totalSourcesChecked: 0, totalItemsFetched: 0, newJobsAdded: 0, existingJobsUpdated: 0,
    validJobsIngested: 0, jobsMarkedClosed: 0, outcome: 'success', errors: [],
  })
  fireEvent.click(screen.getByRole('button', { name: 'Sync All Sources' }))
  expect(await screen.findByText('Source sync reviewed 0 jobs')).toBeVisible()
  expect(scan).toHaveBeenCalledExactlyOnceWith({ isManual: true })
  expect(fetchFeed.mock.calls.filter(([url]) => url.endsWith('latest-jobs.json'))).toHaveLength(1)
})

it.each([false, true])('shows a genuinely empty published catalog with local jobs = %s', async hasLocalJobs => {
  await jobRepository.resetPersonalData()
  if (hasLocalJobs) await jobRepository.loadRemoteCatalog([localJob])
  mockFeed(() => Response.json([]))

  render(<App />)
  expect(await screen.findByText('The published job catalog currently has no available records.')).toBeVisible()
  expect(screen.queryByText('0 of 0 roles shown')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: retryLabel })).not.toBeInTheDocument()
  if (hasLocalJobs) expect(screen.getByText('Local Employer')).toBeVisible()
})

it.each([
  { kind: 'HTTP failure', reply: () => new Response(null, { status: 503 }) },
  { kind: 'network failure', reply: () => Promise.reject(new Error('offline')) },
  { kind: 'invalid JSON', reply: () => new Response('<html>') },
  { kind: 'invalid top-level payload', reply: () => Response.json({ jobs: [] }) },
  { kind: 'invalid job row', reply: () => Response.json([publicJob, { id: 'broken' }]) },
  { kind: 'sample rows only', reply: () => Response.json([{ ...publicJob, isSampleData: true }]) },
])('shows an error and retry for $kind', async ({ reply }) => {
  await jobRepository.resetPersonalData()
  mockFeed(reply)
  const reconcile = vi.spyOn(jobRepository, 'reconcileRemoteFeed')

  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the published job catalog.')
  expect(screen.getByRole('button', { name: retryLabel })).toBeEnabled()
  expect(screen.queryByText('0 of 0 roles shown')).not.toBeInTheDocument()
  expect(screen.queryByText('No jobs match your current filters')).not.toBeInTheDocument()
  expect(reconcile).not.toHaveBeenCalled()
})

it('offers filter reset after a successful catalog load returns no search matches', async () => {
  await jobRepository.resetPersonalData()
  mockFeed(() => Response.json([publicJob]))

  render(<App />)
  await screen.findByText('Published Employer')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'does-not-exist' } })
  expect(screen.getByText('No jobs match your current filters')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Clear All Active Filters' }))
  expect(screen.getByText('Published Employer')).toBeVisible()
})

it('keeps local jobs visible through a failed request and a single retry, with personal data intact', async () => {
  await jobRepository.resetPersonalData()
  await jobRepository.loadRemoteCatalog([localJob])
  await jobRepository.toggleSaveJob(localJob.id)
  await jobRepository.saveOrUpdateApplication({ jobId: localJob.id, stage: 'applied', notes: 'My application notes' })
  await jobRepository.updateCandidatePreferences({ targetGraduationYear: 2029 })
  const retry = pendingResponse()
  const { jobsRequest } = mockFeed(() => new Response(null, { status: 503 }), () => retry.promise)
  const reconcile = vi.spyOn(jobRepository, 'reconcileRemoteFeed')

  render(<App />)
  await screen.findByRole('alert')
  expect(screen.getByText('Local Employer')).toBeVisible()
  const button = screen.getByRole('button', { name: retryLabel })
  act(() => { button.click(); button.click() })
  expect(jobsRequest).toHaveBeenCalledTimes(2)
  expect(screen.getByText('Loading the published job catalog…')).toBeVisible()
  expect(screen.getByText('Local Employer')).toBeVisible()

  retry.resolve(Response.json([publicJob, localJob]))
  expect(await screen.findByText('Published Employer')).toBeVisible()
  expect(screen.getAllByText('Local Employer')).toHaveLength(1)
  expect(reconcile).toHaveBeenCalledTimes(1)
  await expect(jobRepository.getSavedJobIds()).resolves.toContain(localJob.id)
  await expect(jobRepository.getApplicationByJobId(localJob.id)).resolves.toMatchObject({ notes: 'My application notes' })
  await expect(jobRepository.getCandidatePreferences()).resolves.toMatchObject({ targetGraduationYear: 2029 })
  await waitFor(() => expect(screen.queryByText('Loading the published job catalog…')).not.toBeInTheDocument())
})

it('closes mobile navigation with Escape or the backdrop and restores focus to its trigger', async () => {
  await jobRepository.resetPersonalData()
  const { fetchFeed } = mockFeed(() => Response.json([publicJob]))
  render(<App />)
  await screen.findByText('Published Employer')

  const trigger = screen.getByRole('button', { name: 'Open navigation' })
  fireEvent.click(trigger)
  expect(screen.getByRole('button', { name: 'Close navigation' })).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'All destinations' })).toBeInTheDocument()

  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('button', { name: 'Close navigation' })).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()

  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }))
  expect(screen.queryByRole('button', { name: 'Close navigation' })).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
  expect(fetchFeed).toHaveBeenCalled()
})
