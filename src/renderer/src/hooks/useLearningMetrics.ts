import { useSyncExternalStore } from 'react';
import { learningAnalyticsService } from '../services/learningAnalyticsService';

// A notification invalidates derived values even when the preferences are unchanged.
function selectors() {
  return {
    dashboard: learningAnalyticsService.getDashboardSummary.bind(learningAnalyticsService),
    heatmap: learningAnalyticsService.getHeatmap.bind(learningAnalyticsService),
    achievements: learningAnalyticsService.getAchievements.bind(learningAnalyticsService),
    lifetime: learningAnalyticsService.getLifetimeAnalytics.bind(learningAnalyticsService),
  };
}

let snapshot = selectors();
const subscribers = new Set<() => void>();
let unsubscribe: (() => void) | undefined;

function subscribe(refresh: () => void) {
  subscribers.add(refresh);
  if (!unsubscribe) {
    unsubscribe = learningAnalyticsService.subscribe(() => {
      snapshot = selectors();
      subscribers.forEach(listener => listener());
    });
  }
  return () => {
    subscribers.delete(refresh);
    if (subscribers.size === 0) {
      unsubscribe?.();
      unsubscribe = undefined;
    }
  };
}

export function useLearningMetrics() {
  return useSyncExternalStore(subscribe, () => snapshot);
}
