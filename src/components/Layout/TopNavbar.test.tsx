import { describe, expect, it, vi, afterEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TopNavbar } from './TopNavbar'

describe('TopNavbar manual source sync', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('explains the external source requests and does not sync when confirmation is declined', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const onTriggerManualScan = vi.fn()

    render(
      <TopNavbar
        activeTab="discover"
        onOpenMobileSidebar={vi.fn()}
        onTriggerManualScan={onTriggerManualScan}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Sync All Sources' }))

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('contact every enabled public ATS source'))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('up to 10 sources syncing concurrently'))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('do not publish the shared JobRadar feed'))
    expect(onTriggerManualScan).not.toHaveBeenCalled()
  })

  it('runs the source sync only after explicit confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const onTriggerManualScan = vi.fn().mockResolvedValue({
      newJobsAdded: 2,
      validJobsIngested: 5,
      outcome: 'success',
    })

    render(
      <TopNavbar
        activeTab="discover"
        onOpenMobileSidebar={vi.fn()}
        onTriggerManualScan={onTriggerManualScan}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Sync All Sources' }))

    expect(await screen.findByText('Source sync added +2 jobs')).toBeInTheDocument()
    expect(onTriggerManualScan).toHaveBeenCalledTimes(1)
  })
})
