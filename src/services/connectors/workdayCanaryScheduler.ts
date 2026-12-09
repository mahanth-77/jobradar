export type WorkdayCanaryPolicy = 'global' | 'hybrid'

export const WORKDAY_MAX_CONCURRENT_REQUESTS = 2
export const WORKDAY_MIN_REQUEST_INTERVAL_MS = 250
export const MAX_TIMER_DELAY_MS = 2_147_483_647
export const MAX_CANARY_REQUESTS = 120

const BURST_WINDOW_MS = 10_000
const GLOBAL_FALLBACK_PAUSE_MS = 1_000

interface QueueEntry {
  tenant: string
  run: () => void
  cancel: (reason: unknown) => void
}

type Window = { start: number; until: number }
const budgetError = new Error('Workday canary request budget exhausted')

/**
 * Dedicated to one read-only experiment. Both arms use the production fetch
 * limits and retry decisions, with a hard cap at the point of transport.
 */
export class WorkdayCanaryScheduler {
  private readonly queue: QueueEntry[] = []
  private readonly globalWindows: Window[] = []
  private readonly tenantWindows = new Map<string, Window[]>()
  private readonly last429 = new Map<string, number>()
  private readonly starts: number[] = []
  private readonly statuses: Record<number, number> = {}
  private readonly drained: Array<() => void> = []
  private timer?: ReturnType<typeof setTimeout>
  private active = 0
  private completed = 0
  private budgetDenied = 0
  private revertedAt?: number

  readonly policy: WorkdayCanaryPolicy
  readonly requestBudget: number

  constructor(policy: WorkdayCanaryPolicy, requestBudget: number) {
    if (policy !== 'global' && policy !== 'hybrid') throw new Error('Invalid Workday canary policy')
    if (!Number.isInteger(requestBudget) || requestBudget < 1 || requestBudget > MAX_CANARY_REQUESTS) {
      throw new Error('Invalid Workday canary request budget')
    }
    this.policy = policy
    this.requestBudget = requestBudget
  }

  private globalUntil(): number {
    return this.globalWindows.at(-1)?.until ?? 0
  }

  private tenantUntil(tenant: string): number {
    return this.tenantWindows.get(tenant)?.at(-1)?.until ?? 0
  }

  record429(tenant: string, now: number, until: number, hasRetryAfter: boolean): void {
    if (this.policy === 'hybrid' && this.revertedAt === undefined) {
      this.last429.set(tenant, now)
      if ([...this.last429.values()].filter(at => now - at <= BURST_WINDOW_MS).length >= 2) {
        this.revertedAt = now
        // Promote any still-active tenant cooldown when switching back.
        until = Math.max(until, ...[...this.tenantWindows.keys()].map(key => this.tenantUntil(key)))
      } else if (!hasRetryAfter) {
        const windows = this.tenantWindows.get(tenant) ?? []
        windows.push({ start: now, until: Math.max(until, this.tenantUntil(tenant)) })
        this.tenantWindows.set(tenant, windows)
        until = now + GLOBAL_FALLBACK_PAUSE_MS
      }
    }
    this.globalWindows.push({ start: now, until: Math.max(until, this.globalUntil()) })
  }

  cooldownElapsed(tenant: string, now: number): number {
    const windows = [...this.globalWindows, ...(this.tenantWindows.get(tenant) ?? [])]
      .sort((a, b) => a.start - b.start)
    let elapsed = 0
    let end = 0
    for (const window of windows) {
      const until = Math.min(now, window.until)
      elapsed += Math.max(0, until - Math.max(end, window.start))
      end = Math.max(end, until)
    }
    return elapsed
  }

  private clearTimer(): void {
    clearTimeout(this.timer)
    this.timer = undefined
  }

  private drain(): void {
    if (this.starts.length >= this.requestBudget) {
      this.clearTimer()
      for (const entry of this.queue.splice(0)) {
        this.budgetDenied++
        entry.cancel(budgetError)
      }
      return
    }
    if (this.timer || this.active >= WORKDAY_MAX_CONCURRENT_REQUESTS || !this.queue.length) return
    const now = Date.now()
    const earliestTenant = Math.min(...this.queue.map(entry => this.tenantUntil(entry.tenant)))
    const startAfter = Math.max(
      this.globalUntil(),
      earliestTenant,
      (this.starts.at(-1) ?? -Infinity) + WORKDAY_MIN_REQUEST_INTERVAL_MS
    )
    if (startAfter > now) {
      this.timer = setTimeout(() => {
        this.timer = undefined
        this.drain()
      }, Math.min(startAfter - now, MAX_TIMER_DELAY_MS))
      return
    }

    const index = this.queue.findIndex(entry => this.tenantUntil(entry.tenant) <= now)
    const [entry] = this.queue.splice(index, 1)
    this.active++
    entry.run()
  }

  schedule(
    tenant: string,
    request: () => Promise<Response>,
    onResponse: (response: Response) => void,
    signal?: AbortSignal,
    deadlineAt?: number
  ): Promise<Response> {
    return new Promise((resolve, reject) => {
      signal?.throwIfAborted()
      const abort = () => {
        const index = this.queue.indexOf(entry)
        if (index >= 0) this.queue.splice(index, 1)
        entry.cancel(signal?.reason)
        this.clearTimer()
        this.drain()
      }
      const entry: QueueEntry = {
        tenant,
        cancel: reason => {
          signal?.removeEventListener('abort', abort)
          reject(reason)
        },
        run: () => {
          signal?.removeEventListener('abort', abort)
          const startedAt = Date.now()
          if (signal?.aborted || (deadlineAt !== undefined && startedAt >= deadlineAt)) {
            // The engine owns deadline reporting and abort. Park until that
            // signal fires if its timer has not run yet.
            this.release()
            if (signal?.aborted) reject(signal.reason)
            else if (signal) signal.addEventListener('abort', () => reject(signal.reason), { once: true })
            else reject(new Error('Workday canary deadline expired'))
            this.drain()
            return
          }
          this.starts.push(startedAt)
          void (async () => {
            try {
              const response = await request()
              this.statuses[response.status] = (this.statuses[response.status] ?? 0) + 1
              onResponse(response)
              resolve(response)
            } catch (error) {
              reject(error)
            } finally {
              this.completed++
              this.release()
              this.drain()
            }
          })()
          this.drain()
        },
      }
      signal?.addEventListener('abort', abort, { once: true })
      this.queue.push(entry)
      // A newly queued eligible tenant can run before a sleeping tenant.
      if (this.policy === 'hybrid') this.clearTimer()
      this.drain()
    })
  }

  private release(): void {
    this.active--
    if (!this.active) for (const resolve of this.drained.splice(0)) resolve()
  }

  async waitForTransport(): Promise<void> {
    if (this.active) await new Promise<void>(resolve => this.drained.push(resolve))
  }

  summary() {
    const startsPerMinute: Record<number, number> = {}
    const first = this.starts[0]
    for (const start of this.starts) {
      const minute = Math.floor((start - first) / 60_000)
      startsPerMinute[minute] = (startsPerMinute[minute] ?? 0) + 1
    }
    return {
      requestBudget: this.requestBudget,
      started: this.starts.length,
      completed: this.completed,
      http200: this.statuses[200] ?? 0,
      http429: this.statuses[429] ?? 0,
      budgetExhausted: this.starts.length === this.requestBudget,
      budgetDenied: this.budgetDenied,
      firstRequestAtMs: first ?? null,
      startsPerMinute,
      globalCooldownActivations: this.globalWindows.length,
      tenantCooldownActivations: Object.fromEntries([...this.tenantWindows].map(([key, windows]) => [key, windows.length])),
      revertedToSharedCooldown: this.revertedAt !== undefined,
      revertedAtMs: this.revertedAt ?? null,
    }
  }
}
