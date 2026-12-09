import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkdayRequestScheduler } from './workdayRequestScheduler'

describe('production Workday request scheduler', () => {
  let scheduler: WorkdayRequestScheduler

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
    scheduler = new WorkdayRequestScheduler()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const submit = (host: string, request = vi.fn(async () => {}), signal?: AbortSignal) =>
    scheduler.schedule(host, request, () => {}, 250, signal)

  function throttle(host: string, ms: number) {
    scheduler.record429(host, Date.now(), Date.now() + ms)
  }

  it.each(['wd5', 'wd1'])('skips queued %s requests and preserves order when they become eligible', async host => {
    const order: string[] = []
    const track = (label: string) => vi.fn(async () => { order.push(label) })
    throttle(host, 2000)
    const pending = [
      submit(host.toUpperCase(), track('cooling first')),
      submit(host, track('cooling second')),
      submit('wd12', track('wd12')),
      submit('wd108', track('wd108')),
    ]
    await vi.advanceTimersByTimeAsync(1999)
    expect(order).toEqual(['wd12', 'wd108'])
    await vi.advanceTimersByTimeAsync(251)
    await Promise.all(pending)
    expect(order).toEqual(['wd12', 'wd108', 'cooling first', 'cooling second'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('pauses all starts on correlated distinct-host 429s and resumes with normal pacing', async () => {
    throttle('wd5', 60_000)
    throttle(' WD5 ', 60_000)
    const healthy = vi.fn(async () => {})
    await submit('wd12', healthy)
    expect(healthy).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1000)
    throttle('wd1', 2000)
    const secondHealthy = vi.fn(async () => {})
    const pending = [submit('wd12', healthy), submit('wd108', secondHealthy)]
    await vi.advanceTimersByTimeAsync(5000)
    throttle('wd3', 60_000) // Another in-flight response cannot prolong the global pause.
    await vi.advanceTimersByTimeAsync(4999)
    expect(healthy).toHaveBeenCalledTimes(1)
    expect(secondHealthy).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(healthy).toHaveBeenCalledTimes(2)
    expect(secondHealthy).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(250)
    await Promise.all(pending)
    expect(secondHealthy).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not correlate distinct hosts outside the time window', async () => {
    throttle('wd5', 60_000)
    await vi.advanceTimersByTimeAsync(10_001)
    throttle('wd1', 60_000)
    const healthy = vi.fn(async () => {})
    const pending = submit('wd108', healthy)
    await vi.advanceTimersByTimeAsync(0)
    expect(healthy).toHaveBeenCalledTimes(1)
    await pending
  })

  it('keeps the shared concurrency ceiling while a request is in flight', async () => {
    const releases: Array<() => void> = []
    const held = vi.fn(() => new Promise<void>(resolve => releases.push(resolve)))
    const third = vi.fn(async () => {})
    const pending = [submit('wd5', held), submit('wd12', held), submit('wd108', third)]
    await vi.advanceTimersByTimeAsync(1000)
    expect(held).toHaveBeenCalledTimes(2)
    expect(third).not.toHaveBeenCalled()
    releases[0]()
    await vi.advanceTimersByTimeAsync(0)
    expect(third).toHaveBeenCalledTimes(1)
    releases[1]()
    await Promise.all(pending)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('removes the wake-up timer when the last pending request is aborted', async () => {
    throttle('wd5', Infinity)
    const controller = new AbortController()
    const fetch = vi.fn(async () => {})
    const queued = submit('wd5', fetch, controller.signal)
    const rejected = expect(queued).rejects.toThrow('deadline')
    expect(vi.getTimerCount()).toBe(1)
    controller.abort(new Error('deadline'))
    await rejected
    expect(vi.getTimerCount()).toBe(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})
