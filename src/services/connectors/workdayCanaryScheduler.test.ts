import { afterEach, expect, it, vi } from 'vitest'
import { WorkdayCanaryScheduler } from './workdayCanaryScheduler'

afterEach(() => vi.useRealTimers())

const ok = () => Promise.resolve(new Response(null, { status: 200 }))
const ignoreResponse = () => undefined

it.each(['global', 'hybrid', 'slow-global'] as const)('keeps the %s arm within its budget, fetch slots and pacing', async policy => {
  vi.useFakeTimers({ now: 1_000 })
  const scheduler = new WorkdayCanaryScheduler(policy, 4)
  const starts: number[] = []
  let inFlight = 0
  let peak = 0
  const request = async () => {
    starts.push(Date.now())
    peak = Math.max(peak, ++inFlight)
    const duration = policy === 'slow-global' ? (starts.length === 1 ? 1_300 : 100) : 1_000
    await new Promise(resolve => setTimeout(resolve, duration))
    inFlight--
    return ok()
  }
  const pending = Promise.allSettled(Array.from({ length: 8 }, () =>
    scheduler.schedule('tenant', request, ignoreResponse)
  ))
  await vi.runAllTimersAsync()
  const results = await pending
  expect(results.map(result => result.status)).toEqual([
    'fulfilled', 'fulfilled', 'fulfilled', 'fulfilled', 'rejected', 'rejected', 'rejected', 'rejected',
  ])
  expect(starts).toEqual(policy === 'slow-global' ? [1_000, 2_300, 3_300, 4_300] : [1_000, 1_250, 2_000, 2_250])
  expect(peak).toBe(policy === 'slow-global' ? 1 : 2)
  expect(scheduler.summary()).toMatchObject({
    started: 4, completed: 4, http200: 4,
    maxConcurrentRequests: policy === 'slow-global' ? 1 : 2,
    minStartIntervalMs: policy === 'slow-global' ? 1_000 : 250,
  })
  expect(scheduler.summary()).toMatchObject({ budgetExhausted: true, budgetDenied: 4, startsPerMinute: { 0: 4 } })
})

it('uses full shared fallback in global mode and tenant fallback in hybrid mode', async () => {
  vi.useFakeTimers({ now: 1_000 })
  for (const policy of ['global', 'hybrid'] as const) {
    vi.setSystemTime(1_000)
    const scheduler = new WorkdayCanaryScheduler(policy, 3)
    const started: Record<string, number> = {}
    scheduler.record429('first', 1_000, 9_000, false)
    const pending = ['first', 'second'].map(tenant => scheduler.schedule(tenant, () => {
      started[tenant] = Date.now()
      return ok()
    }, ignoreResponse))
    await vi.runAllTimersAsync()
    await Promise.all(pending)
    expect(started).toEqual(policy === 'global'
      ? { first: 9_000, second: 9_250 }
      : { first: 9_000, second: 2_000 })
    expect(scheduler.cooldownElapsed('first', 9_000)).toBe(8_000)
    expect(scheduler.cooldownElapsed('second', 9_000)).toBe(policy === 'global' ? 8_000 : 1_000)
  }
})

it('reverts on a two-tenant burst and promotes an outstanding fallback deadline', async () => {
  vi.useFakeTimers({ now: 1_000 })
  const scheduler = new WorkdayCanaryScheduler('hybrid', 3)
  scheduler.record429('first', 1_000, 9_000, false)
  vi.setSystemTime(2_000)
  scheduler.record429('second', 2_000, 3_000, false)
  const request = vi.fn(ok)
  const pending = scheduler.schedule('third', request, ignoreResponse)
  await vi.advanceTimersByTimeAsync(6_999)
  expect(request).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await pending
  expect(scheduler.summary()).toMatchObject({
    revertedToSharedCooldown: true, revertedAtMs: 2_000,
    globalCooldownActivations: 2, tenantCooldownActivations: { first: 1 },
  })
})

it('honors Retry-After globally without waiting for a burst', async () => {
  vi.useFakeTimers({ now: 1_000 })
  const scheduler = new WorkdayCanaryScheduler('hybrid', 3)
  scheduler.record429('first', 1_000, 13_000, true)
  const request = vi.fn(ok)
  const pending = scheduler.schedule('second', request, ignoreResponse)
  await vi.advanceTimersByTimeAsync(11_999)
  expect(request).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await pending
  expect(request).toHaveBeenCalledOnce()
  expect(scheduler.summary().revertedToSharedCooldown).toBe(false)
})

it.each(['hybrid', 'slow-global'] as const)('does not start a queued %s request at its deadline or after cancellation', async policy => {
  vi.useFakeTimers({ now: 1_000 })
  const scheduler = new WorkdayCanaryScheduler(policy, 5)
  scheduler.record429('tenant', 1_000, 2_000, true)
  const request = vi.fn(ok)
  const deadline = new AbortController()
  const cancelled = new AbortController()
  const expired = scheduler.schedule('tenant', request, ignoreResponse, deadline.signal, 2_000)
  const queued = scheduler.schedule('tenant', request, ignoreResponse, cancelled.signal)
  const pending = Promise.allSettled([expired, queued])
  cancelled.abort()
  await vi.advanceTimersByTimeAsync(1_000)
  deadline.abort()
  await vi.runAllTimersAsync()
  expect((await pending).map(result => result.status)).toEqual(['rejected', 'rejected'])
  expect(request).not.toHaveBeenCalled()
  expect(scheduler.summary().started).toBe(0)
})

it('keeps default connectors on the production shared scheduler when a hybrid experiment exists', async () => {
  vi.useFakeTimers({ now: 10_000 })
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  try {
    const { createConnectorForSource, EMPLOYER_SOURCE_REGISTRY } = await import('../registry/sourceRegistry')
    const source = EMPLOYER_SOURCE_REGISTRY.find(entry => entry.id === 'src-workday-nvidia')!
    const other = EMPLOYER_SOURCE_REGISTRY.find(entry => entry.id === 'src-workday-adobe')!
    const experimentalSchedulers = [
      new WorkdayCanaryScheduler('hybrid', 1),
      new WorkdayCanaryScheduler('slow-global', 1),
    ]
    for (const scheduler of experimentalSchedulers) scheduler.record429('nvidia', Date.now(), Infinity, true)
    const emptyBoard = () => Response.json({ total: 0, jobPostings: [] })
    const firstFetch = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockImplementation(async () => emptyBoard())
    const secondFetch = vi.fn<typeof fetch>().mockImplementation(async () => emptyBoard())
    vi.stubGlobal('fetch', (input: RequestInfo | URL) =>
      String(input).includes('nvidia.') ? firstFetch(input) : secondFetch(input)
    )
    const first = createConnectorForSource(source).fetchListings()
    await vi.advanceTimersByTimeAsync(0)
    const second = createConnectorForSource(other).fetchListings()
    expect(firstFetch).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(999)
    expect(secondFetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(firstFetch).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(249)
    expect(secondFetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await Promise.all([first, second])
    expect(firstFetch).toHaveBeenCalledTimes(2)
    expect(secondFetch).toHaveBeenCalledOnce()
    for (const scheduler of experimentalSchedulers) expect(scheduler.summary().started).toBe(0)
  } finally {
    vi.unstubAllGlobals()
    random.mockRestore()
  }
})
