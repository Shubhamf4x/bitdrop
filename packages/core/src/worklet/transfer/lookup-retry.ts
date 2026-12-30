const FAST_DELAY_MS = 5_000
const FAST_ATTEMPTS = 24
const SLOW_DELAY_MS = 60_000

export function lookupRetryDelay(attempt: number): number {
  return attempt < FAST_ATTEMPTS ? FAST_DELAY_MS : SLOW_DELAY_MS
}

export class LookupRetry {
  private timer: ReturnType<typeof setTimeout> | null = null
  private run = 0

  constructor(
    private readonly lookup: () => Promise<unknown>,
    private readonly isConnected: () => boolean
  ) {}

  start(): void {
    this.stop()
    this.schedule(this.run, 0)
  }

  stop(): void {
    this.run += 1
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private schedule(run: number, attempt: number): void {
    this.timer = setTimeout(() => {
      void this.tick(run, attempt)
    }, lookupRetryDelay(attempt))
  }

  private async tick(run: number, attempt: number): Promise<void> {
    const connected = this.isConnected()
    if (!connected) {
      try {
        await this.lookup()
      } catch (err) {
        console.warn('LookupRetry: lookup failed', err instanceof Error ? err.message : String(err))
      }
    }
    if (run === this.run) this.schedule(run, connected ? 0 : attempt + 1)
  }
}
