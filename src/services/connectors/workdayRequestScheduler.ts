import {
  MAX_TIMER_DELAY_MS,
  WORKDAY_MAX_CONCURRENT_REQUESTS,
} from './workdayCanaryScheduler'
import type { WorkdayMeasurement } from './workdayConnector'

// Two distinct hosts within this window trip a fixed pause. Responses already
// in flight can extend their host cooldown, but cannot extend the global pause.
const CORRELATION_WINDOW_MS = 10_000
const EMERGENCY_PAUSE_MS = 10_000

interface Cooldown {
  until: number
  startedAt: number
  previousMs: number
}

interface QueuedRequest {
  host: Cooldown
  minIntervalMs: number
  measurement?: WorkdayMeasurement
  run: () => void
}

const elapsed = (cooldown: Cooldown, now: number) =>
  cooldown.previousMs + Math.max(0, Math.min(now, cooldown.until) - cooldown.startedAt)

function extend(cooldown: Cooldown, now: number, until: number): void {
  if (until <= cooldown.until) return
  if (now >= cooldown.until) {
    cooldown.previousMs = elapsed(cooldown, now)
    cooldown.startedAt = now
  }
  cooldown.until = until
}

export class WorkdayRequestScheduler {
  private readonly queue: QueuedRequest[] = []
  private readonly hosts = new Map<string, Cooldown>()
  private readonly recent429s = new Map<Cooldown, number>()
  private readonly emergency: Cooldown = { until: 0, startedAt: 0, previousMs: 0 }
  private active = 0
  private lastStartedAt = -Infinity
  private timer?: ReturnType<typeof setTimeout>

  private hostState(host: string): Cooldown {
    const key = host.trim().toLowerCase()
    let state = this.hosts.get(key)
    if (!state) {
      state = { ...this.emergency }
      this.hosts.set(key, state)
    }
    return state
  }

  cooldownElapsed(host: string, now: number): number {
    return elapsed(this.hostState(host), now)
  }

  record429(host: string, now: number, until: number): void {
    const state = this.hostState(host)
    extend(state, now, until)

    if (now < this.emergency.until) return
    for (const [other, timestamp] of this.recent429s) {
      if (now - timestamp > CORRELATION_WINDOW_MS) this.recent429s.delete(other)
    }
    this.recent429s.set(state, now)
    if (this.recent429s.size >= 2) {
      this.recent429s.clear()
      extend(this.emergency, now, now + EMERGENCY_PAUSE_MS)
      for (const entry of this.hosts.values()) extend(entry, now, this.emergency.until)
    }
  }

  private drain(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    while (this.active < WORKDAY_MAX_CONCURRENT_REQUESTS && this.queue.length) {
      const now = Date.now()
      let earliest = Infinity
      let next = this.queue[0]
      // Pick the oldest eligible request. A cooling host keeps its relative
      // position without blocking other hosts or accumulating extra starts.
      const index = this.queue.findIndex(entry => {
        const readyAt = Math.max(this.lastStartedAt + entry.minIntervalMs, entry.host.until)
        if (readyAt < earliest) {
          earliest = readyAt
          next = entry
        }
        return readyAt <= now
      })

      if (index === -1) {
        const delay = Math.min(earliest - now, MAX_TIMER_DELAY_MS)
        if (next.measurement && next.host.until > now) {
          next.measurement.cooldownTimerArms++
          next.measurement.cooldownTimerDelayMs += delay
        }
        this.timer = setTimeout(() => {
          this.timer = undefined
          this.drain()
        }, delay)
        return
      }

      const [entry] = this.queue.splice(index, 1)
      this.active++
      this.lastStartedAt = now
      entry.run()
    }
  }

  schedule<T>(
    host: string,
    request: () => Promise<T>,
    onResponse: (value: T) => void,
    minIntervalMs: number,
    signal?: AbortSignal,
    measurement?: WorkdayMeasurement,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      signal?.throwIfAborted()
      const state = this.hostState(host)
      const cancelQueued = () => {
        this.queue.splice(this.queue.indexOf(entry), 1)
        if (measurement) {
          measurement.queuedDeadlineExpirations++
          if (state.until > Date.now()) measurement.queuedDeadlineExpirationsDuringCooldown++
        }
        reject(signal?.reason)
        this.drain()
      }
      const entry: QueuedRequest = {
        host: state,
        minIntervalMs,
        measurement,
        run: () => {
          signal?.removeEventListener('abort', cancelQueued)
          void Promise.resolve().then(async () => {
            try {
              signal?.throwIfAborted()
              const value = await request()
              // Record a 429 before releasing the slot and reconsidering the queue.
              onResponse(value)
              resolve(value)
            } catch (error) {
              reject(error)
            } finally {
              this.active--
              this.drain()
            }
          })
        },
      }
      signal?.addEventListener('abort', cancelQueued, { once: true })
      this.queue.push(entry)
      this.drain()
    })
  }
}
