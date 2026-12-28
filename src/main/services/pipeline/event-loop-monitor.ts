import { EventEmitter } from 'events';

export class EventLoopMonitor extends EventEmitter {
  private static instance: EventLoopMonitor | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private currentLagMs = 0;
  private isHighLag = false;
  private lowLagConsecutiveTicks = 0;

  public static getInstance(): EventLoopMonitor {
    if (!EventLoopMonitor.instance) {
      EventLoopMonitor.instance = new EventLoopMonitor();
    }
    return EventLoopMonitor.instance;
  }

  constructor() {
    super();
    this.startMonitoring();
  }

  public startMonitoring(intervalMs = 500) {
    if (this.intervalTimer) return;

    this.intervalTimer = setInterval(() => {
      const start = Date.now();
      setImmediate(() => {
        const lag = Date.now() - start;
        this.currentLagMs = lag;

        if (lag > 100 && !this.isHighLag) {
          this.isHighLag = true;
          this.lowLagConsecutiveTicks = 0;
          console.warn(`[EventLoopMonitor] High Event Loop Lag Detected: ${lag}ms -> Enabling Performance Mode`);
          this.emit('mode-change', { isHighLag: true, lagMs: lag });
        } else if (lag < 30 && this.isHighLag) {
          this.lowLagConsecutiveTicks++;
          if (this.lowLagConsecutiveTicks >= 3) {
            this.isHighLag = false;
            this.lowLagConsecutiveTicks = 0;
            this.emit('mode-change', { isHighLag: false, lagMs: lag });
          }
        }
      });
    }, intervalMs);
  }

  public stopMonitoring() {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }

  public getLagMs(): number {
    return this.currentLagMs;
  }

  public isPerformanceModeActive(): boolean {
    return this.isHighLag;
  }

  public async yieldControl(): Promise<void> {
    return new Promise((resolve) => setImmediate(resolve));
  }
}
