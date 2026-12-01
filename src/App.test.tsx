import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from './App'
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
  const button = screen.getByRole('button', { name: 'Reset Personal Data' })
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
  expect(fetchFeed).toHaveBeenCalledWith(expect.stringMatching(/latest-jobs\.json$/))
})
