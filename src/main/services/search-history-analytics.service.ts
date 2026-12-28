import type { SearchHistoryItem, SearchAnalyticsData } from '../../shared/media-contracts';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

export type { SearchHistoryItem, SearchAnalyticsData } from '../../shared/media-contracts';

export class SearchHistoryAnalyticsService {
  private historyFilePath: string;
  private analyticsFilePath: string;

  constructor(userData = app ? app.getPath('userData') : process.cwd()) {
    this.historyFilePath = path.join(userData, 'search-history.json');
    this.analyticsFilePath = path.join(userData, 'search-analytics.json');
    this.ensureFilesExist();
  }

  private ensureFilesExist() {
    if (!fs.existsSync(this.historyFilePath)) {
      fs.writeFileSync(this.historyFilePath, JSON.stringify([]), 'utf-8');
    }
    if (!fs.existsSync(this.analyticsFilePath)) {
      const defaultAnalytics: SearchAnalyticsData = {
        totalSearches: 0,
        averageLatencyMs: 12,
        mostSearchedTerms: [],
        failedSearches: [],
        popularFilters: [],
        popularTags: [],
        mostOpenedResults: [],
        indexBuildTimeMs: 45,
        lastIndexUpdate: new Date().toISOString()
      };
      fs.writeFileSync(this.analyticsFilePath, JSON.stringify(defaultAnalytics, null, 2), 'utf-8');
    }
  }

  public getSearchHistory(): SearchHistoryItem[] {
    try {
      if (fs.existsSync(this.historyFilePath)) {
        return JSON.parse(fs.readFileSync(this.historyFilePath, 'utf-8'));
      }
    } catch (e) {
      console.warn('[SearchHistory] Error reading search history:', e);
    }
    return [];
  }

  public addSearchQuery(query: string, resultCount: number = 0, latencyMs: number = 0): SearchHistoryItem | null {
    if (!query || !query.trim()) return null;
    const cleanQuery = query.trim();

    try {
      const history = this.getSearchHistory();
      const existingIndex = history.findIndex((h) => h.query.toLowerCase() === cleanQuery.toLowerCase());

      let item: SearchHistoryItem;
      if (existingIndex >= 0) {
        item = history[existingIndex];
        item.useCount += 1;
        item.lastUsed = new Date().toISOString();
        // Move to front
        history.splice(existingIndex, 1);
        history.unshift(item);
      } else {
        item = {
          id: `search-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          query: cleanQuery,
          timestamp: new Date().toISOString(),
          isPinned: false,
          isFavorite: false,
          useCount: 1,
          lastUsed: new Date().toISOString()
        };
        history.unshift(item);
      }

      // Limit history to top 200 items
      const trimmedHistory = history.slice(0, 200);
      fs.writeFileSync(this.historyFilePath, JSON.stringify(trimmedHistory, null, 2), 'utf-8');

      // Record analytics
      this.recordQueryAnalytics(cleanQuery, resultCount, latencyMs);

      return item;
    } catch (e) {
      console.error('[SearchHistory] Error saving search query:', e);
      return null;
    }
  }

  public pinQuery(id: string, isPinned: boolean): boolean {
    try {
      const history = this.getSearchHistory();
      const item = history.find((h) => h.id === id);
      if (item) {
        item.isPinned = isPinned;
        fs.writeFileSync(this.historyFilePath, JSON.stringify(history, null, 2), 'utf-8');
        return true;
      }
    } catch (e) {
      console.error('[SearchHistory] Error pinning query:', e);
    }
    return false;
  }

  public deleteSearchItem(id: string): boolean {
    try {
      const history = this.getSearchHistory();
      const filtered = history.filter((h) => h.id !== id);
      fs.writeFileSync(this.historyFilePath, JSON.stringify(filtered, null, 2), 'utf-8');
      return true;
    } catch (e) {
      console.error('[SearchHistory] Error deleting search item:', e);
    }
    return false;
  }

  public clearSearchHistory(): boolean {
    try {
      fs.writeFileSync(this.historyFilePath, JSON.stringify([]), 'utf-8');
      return true;
    } catch (e) {
      console.error('[SearchHistory] Error clearing history:', e);
    }
    return false;
  }

  public exportSearchHistory(): string {
    const history = this.getSearchHistory();
    const analytics = this.getAnalytics();
    return JSON.stringify({ history, analytics }, null, 2);
  }

  public importSearchHistory(jsonContent: string): boolean {
    try {
      const parsed = JSON.parse(jsonContent);
      if (Array.isArray(parsed.history)) {
        fs.writeFileSync(this.historyFilePath, JSON.stringify(parsed.history, null, 2), 'utf-8');
        return true;
      }
    } catch (e) {
      console.error('[SearchHistory] Error importing history:', e);
    }
    return false;
  }

  public getAnalytics(): SearchAnalyticsData {
    try {
      if (fs.existsSync(this.analyticsFilePath)) {
        return JSON.parse(fs.readFileSync(this.analyticsFilePath, 'utf-8'));
      }
    } catch (e) {
      console.warn('[SearchAnalytics] Error reading analytics file:', e);
    }
    return {
      totalSearches: 0,
      averageLatencyMs: 12,
      mostSearchedTerms: [],
      failedSearches: [],
      popularFilters: [],
      popularTags: [],
      mostOpenedResults: [],
      indexBuildTimeMs: 45,
      lastIndexUpdate: new Date().toISOString()
    };
  }

  private recordQueryAnalytics(query: string, resultCount: number, latencyMs: number) {
    try {
      const analytics = this.getAnalytics();
      analytics.totalSearches += 1;

      // Update rolling average latency
      if (latencyMs > 0) {
        analytics.averageLatencyMs = Math.round(
          (analytics.averageLatencyMs * (analytics.totalSearches - 1) + latencyMs) / analytics.totalSearches
        );
      }

      // Update most searched terms
      const termEntry = analytics.mostSearchedTerms.find((t) => t.term.toLowerCase() === query.toLowerCase());
      if (termEntry) {
        termEntry.count += 1;
      } else {
        analytics.mostSearchedTerms.push({ term: query, count: 1 });
      }
      analytics.mostSearchedTerms.sort((a, b) => b.count - a.count);
      analytics.mostSearchedTerms = analytics.mostSearchedTerms.slice(0, 20);

      // Record failed search
      if (resultCount === 0) {
        analytics.failedSearches.unshift({ term: query, timestamp: new Date().toISOString() });
        analytics.failedSearches = analytics.failedSearches.slice(0, 50);
      }

      fs.writeFileSync(this.analyticsFilePath, JSON.stringify(analytics, null, 2), 'utf-8');
    } catch (e) {
      console.error('[SearchAnalytics] Error updating analytics:', e);
    }
  }

  public updateIndexStats(buildTimeMs: number) {
    try {
      const analytics = this.getAnalytics();
      analytics.indexBuildTimeMs = buildTimeMs;
      analytics.lastIndexUpdate = new Date().toISOString();
      fs.writeFileSync(this.analyticsFilePath, JSON.stringify(analytics, null, 2), 'utf-8');
    } catch (error) { console.warn('Could not update index statistics',error); }
  }
}

export const searchHistoryAnalyticsService = new SearchHistoryAnalyticsService();
