export type AnalyticsEventType =
  | 'SESSION_STARTED'
  | 'SESSION_UPDATED'
  | 'SESSION_FLUSHED'
  | 'SESSION_COMPLETED'
  | 'DAY_CHANGED'
  | 'CACHE_UPDATED';

export interface AnalyticsEvent {
  type: AnalyticsEventType;
  timestamp: string;
  payload?: unknown;
}

type EventCallback = (event: AnalyticsEvent) => void;

class AnalyticsEventBus {
  private listeners: Map<AnalyticsEventType, Set<EventCallback>> = new Map();
  private globalListeners: Set<EventCallback> = new Set();
  private eventHistory: AnalyticsEvent[] = [];

  public subscribe(type: AnalyticsEventType, callback: EventCallback): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(callback);

    return () => {
      this.listeners.get(type)?.delete(callback);
    };
  }

  public subscribeAll(callback: EventCallback): () => void {
    this.globalListeners.add(callback);
    return () => {
      this.globalListeners.delete(callback);
    };
  }

  public emit(type: AnalyticsEventType, payload?: unknown): void {
    const event: AnalyticsEvent = {
      type,
      timestamp: new Date().toISOString(),
      payload,
    };

    // Maintain max 50 event history items for debugging
    this.eventHistory.push(event);
    if (this.eventHistory.length > 50) {
      this.eventHistory.shift();
    }

    // Notify type-specific listeners
    const typeListeners = this.listeners.get(type);
    if (typeListeners) {
      typeListeners.forEach((cb) => {
        try {
          cb(event);
        } catch (e) {
          console.error(`[EventBus] Error in listener for ${type}:`, e);
        }
      });
    }

    // Notify global listeners
    this.globalListeners.forEach((cb) => {
      try {
        cb(event);
      } catch (e) {
        console.error('[EventBus] Error in global listener:', e);
      }
    });
  }

  public getSubscriberCount(): number {
    let count = this.globalListeners.size;
    this.listeners.forEach((set) => {
      count += set.size;
    });
    return count;
  }

  public getEventHistory(): AnalyticsEvent[] {
    return [...this.eventHistory];
  }
}

export const analyticsEventBus = new AnalyticsEventBus();
