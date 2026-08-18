import { describe, it, expect } from 'vitest';

describe('Global Search Matching and Regex Highlighting Suite', () => {
  // Test regex match highlighter splits
  const highlightText = (text: string, query: string): { text: string; isMatch: boolean }[] => {
    if (!query.trim()) return [{ text, isMatch: false }];
    const escaped = query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map(part => ({
      text: part,
      isMatch: part.toLowerCase() === query.toLowerCase()
    }));
  };

  it('should split match highlighting safely with plain text queries', () => {
    const text = 'Inception (2010)';
    const query = 'cept';
    const result = highlightText(text, query);
    
    expect(result.length).toBe(3);
    expect(result[0]).toEqual({ text: 'In', isMatch: false });
    expect(result[1]).toEqual({ text: 'cept', isMatch: true });
    expect(result[2]).toEqual({ text: 'ion (2010)', isMatch: false });
  });

  it('should escape special regex characters safely and avoid syntax errors', () => {
    const text = 'Stranger Things (S01E01).mp4';
    const query = '(S01E01)';
    const result = highlightText(text, query);

    expect(result.length).toBe(3);
    expect(result[0]).toEqual({ text: 'Stranger Things ', isMatch: false });
    expect(result[1]).toEqual({ text: '(S01E01)', isMatch: true });
    expect(result[2]).toEqual({ text: '.mp4', isMatch: false });
  });

  // Test folder filter conditions
  const filterMediaItem = (item: { filePath: string; resolution?: string }, filterType: string): boolean => {
    const path = item.filePath.toLowerCase();
    switch (filterType) {
      case 'movies':
        return path.includes('movies') || path.includes('movie');
      case 'courses':
        return path.includes('courses') || path.includes('course');
      case 'anime':
        return path.includes('anime');
      case '4k':
        return !!(item.resolution?.includes('3840') || item.resolution?.includes('2160'));
      case '1080p':
        return !!item.resolution?.includes('1080');
      default:
        return false;
    }
  };

  it('should resolve folder filters correctly by path checks', () => {
    const courseVideo = { filePath: 'D:\\Learning\\NodeJS-Course\\lecture1.mp4' };
    const movieVideo = { filePath: 'E:\\Movies\\Action\\matrix.mkv' };

    expect(filterMediaItem(courseVideo, 'courses')).toBe(true);
    expect(filterMediaItem(courseVideo, 'movies')).toBe(false);

    expect(filterMediaItem(movieVideo, 'movies')).toBe(true);
    expect(filterMediaItem(movieVideo, 'courses')).toBe(false);
  });

  it('should resolve resolution flags accurately', () => {
    const item4K = { filePath: '/vid.mp4', resolution: '3840x2160' };
    const item1080p = { filePath: '/vid2.mp4', resolution: '1920x1080' };

    expect(filterMediaItem(item4K, '4k')).toBe(true);
    expect(filterMediaItem(item4K, '1080p')).toBe(false);

    expect(filterMediaItem(item1080p, '1080p')).toBe(true);
    expect(filterMediaItem(item1080p, '4k')).toBe(false);
  });
});
