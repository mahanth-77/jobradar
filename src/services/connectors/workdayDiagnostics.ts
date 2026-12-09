type RequestKind = 'firstPage' | 'laterPage' | 'detail'
type TimeoutPhase = 'before_request' | 'during_request' | 'processing'

export interface WorkdayRequestTiming {
  kind: RequestKind
  page?: number
  detail?: number
  retry: number
  queuedAtMs: number
  cooldownAtEnqueueMs: number
  startedAtMs?: number
  queueEndedAtMs?: number
  cooldownWaitMs?: number
  headersAtMs?: number
  bodyStartedAtMs?: number
  bodyEndedAtMs?: number
  status?: number
  retryAfterMs?: number | 'overflow' | null
  cooldownStartedAtMs?: number
  cooldownUntilMs?: number | 'overflow'
}

export const workdayDiagnostics = new WeakMap<AbortSignal, WorkdayAttemptTiming>()

export class WorkdayAttemptTiming {
  readonly startedAtMs = Date.now()
  readonly requests: WorkdayRequestTiming[] = []
  readonly details: Array<{ startedAtMs: number; endedAtMs?: number }> = []
  deadlineAtMs?: number
  paginationComplete = false
  detailsPlanned = 0
  detailsCompleted = 0
  paginationStartedAtMs?: number
  paginationEndedAtMs?: number

  snapshot(timedOut: boolean, cooldownElapsed: (now: number) => number) {
    const now = Date.now()
    const timeoutPhases = new Set<TimeoutPhase>()
    const requests = this.requests.map(request => {
      const {
        cooldownAtEnqueueMs, queueEndedAtMs, headersAtMs, bodyStartedAtMs, bodyEndedAtMs, ...fields
      } = request
      const { queuedAtMs, startedAtMs } = fields
      const cooldownWaitMs = request.cooldownWaitMs ?? cooldownElapsed(now) - cooldownAtEnqueueMs
      if (timedOut) {
        if (queueEndedAtMs === undefined) timeoutPhases.add('before_request')
        if ((startedAtMs !== undefined && headersAtMs === undefined) ||
            (bodyStartedAtMs !== undefined && bodyEndedAtMs === undefined)) {
          timeoutPhases.add('during_request')
        }
      }
      return {
        ...fields,
        queueWaitMs: Math.max(0, (queueEndedAtMs ?? now) - queuedAtMs - cooldownWaitMs),
        cooldownWaitMs,
        httpDurationMs: startedAtMs === undefined ? null :
          (headersAtMs ?? now) - startedAtMs +
          (bodyStartedAtMs === undefined ? 0 : (bodyEndedAtMs ?? now) - bodyStartedAtMs),
        bodyDurationMs: bodyStartedAtMs === undefined ? null : (bodyEndedAtMs ?? now) - bodyStartedAtMs,
      }
    })
    if (timedOut && timeoutPhases.size === 0) timeoutPhases.add('processing')
    return {
      startedAtMs: this.startedAtMs,
      attemptDurationMs: now - this.startedAtMs,
      timedOut,
      ...(this.deadlineAtMs === undefined ? {} : {
        paginationComplete: this.paginationComplete,
        detailsPlanned: this.detailsPlanned,
        detailsCompleted: this.detailsCompleted,
      }),
      timeoutPhases: [...timeoutPhases],
      paginationDurationMs: this.paginationStartedAtMs === undefined ? null :
        (this.paginationEndedAtMs ?? now) - this.paginationStartedAtMs,
      detailDurationsMs: this.details.map(detail => (detail.endedAtMs ?? now) - detail.startedAtMs),
      retryCount: requests.filter(request => request.retry > 0 && request.startedAtMs !== undefined).length,
      requests,
    }
  }
}

export type WorkdayAttemptDiagnostic = ReturnType<WorkdayAttemptTiming['snapshot']> & {
  sourceId: string
  attempt: number
}
