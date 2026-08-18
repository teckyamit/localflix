import { describe, it, expect } from 'vitest';

describe('Watch Progress and Statistics Calculation Suite', () => {
  const calculateStats = (items: { duration: number; progress?: { currentTime: number; completed: boolean } }[]) => {
    const watchedItems = items.filter(item => item.progress);
    
    const totalSeconds = watchedItems.reduce((acc, item) => {
      return acc + (item.progress?.currentTime || 0);
    }, 0);

    const hoursWatched = (totalSeconds / 3600).toFixed(1);

    const completedItems = watchedItems.filter(item => item.progress?.completed);
    const totalWatchedCount = watchedItems.length;
    const completedCount = completedItems.length;

    const completionRate = totalWatchedCount > 0 
      ? Math.round((completedCount / totalWatchedCount) * 100) 
      : 0;

    const topWatched = [...watchedItems]
      .sort((a, b) => {
        const progressA = (a.progress?.currentTime || 0) / (a.duration || 1);
        const progressB = (b.progress?.currentTime || 0) / (b.duration || 1);
        return progressB - progressA;
      });

    return {
      hoursWatched,
      totalWatchedCount,
      completedCount,
      completionRate,
      topWatched
    };
  };

  it('should sum hours watched and compute counts correctly', () => {
    const list = [
      { duration: 3600, progress: { currentTime: 1800, completed: false } },
      { duration: 7200, progress: { currentTime: 7200, completed: true } },
      { duration: 5000 } // unwatched
    ];

    const stats = calculateStats(list);
    
    // totalSeconds watched: 1800 + 7200 = 9000s -> 9000/3600 = 2.5h
    expect(stats.hoursWatched).toBe('2.5');
    expect(stats.totalWatchedCount).toBe(2);
    expect(stats.completedCount).toBe(1);
    expect(stats.completionRate).toBe(50); // 1 / 2 = 50%
  });

  it('should sort top watched videos in descending progress order', () => {
    const list = [
      { duration: 100, progress: { currentTime: 10, completed: false } }, // 10% progress
      { duration: 100, progress: { currentTime: 95, completed: true } },  // 95% progress
      { duration: 100, progress: { currentTime: 50, completed: false } }  // 50% progress
    ];

    const stats = calculateStats(list);
    
    expect(stats.topWatched[0].progress?.currentTime).toBe(95);
    expect(stats.topWatched[1].progress?.currentTime).toBe(50);
    expect(stats.topWatched[2].progress?.currentTime).toBe(10);
  });
});
