import { describe, it, expect } from 'vitest';
import { MediaClassifier } from '../src/shared/services/mediaClassifier';

describe('MediaClassifier Unit Tests', () => {
  it('should classify audio extensions as MUSIC', () => {
    expect(MediaClassifier.classify('C:/Music/song.mp3')).toBe('MUSIC');
    expect(MediaClassifier.classify('C:/Music/track.flac')).toBe('MUSIC');
    expect(MediaClassifier.classify('C:/Music/audio.wav')).toBe('MUSIC');
    expect(MediaClassifier.classify('C:/Music/song.m4a')).toBe('MUSIC');
    expect(MediaClassifier.classify('C:/Music/song.ogg')).toBe('MUSIC');
    expect(MediaClassifier.classify('C:/Music/song.alac')).toBe('MUSIC');
  });

  it('should classify TV show episode patterns as TV_SHOW', () => {
    expect(MediaClassifier.classify('C:/TV/Breaking Bad S01E01.mp4')).toBe('TV_SHOW');
    expect(MediaClassifier.classify('C:/TV/Office 1x02.mkv')).toBe('TV_SHOW');
    expect(MediaClassifier.classify('C:/TV/Show Season 1 Episode 5.avi')).toBe('TV_SHOW');
    expect(MediaClassifier.classify('C:/TV/Anime Episode 12.mkv')).toBe('TV_SHOW');
  });

  it('should classify Music Videos by folder or filename keywords as MUSIC_VIDEO', () => {
    expect(MediaClassifier.classify('C:/Music Videos/artist_song.mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Concerts/live_show.mkv')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Videos/Artist - Song (Official Video).mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Videos/Artist - Track (Lyric Video).mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Videos/track_remix.mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Videos/unplugged_session.mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Videos/movie_ost.mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Album/track.mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Artist/performance.mp4')).toBe('MUSIC_VIDEO');
    expect(MediaClassifier.classify('C:/Videos/track.mp4', { artist: 'A.R. Rahman', duration: 300 })).toBe('MUSIC_VIDEO');
  });

  it('should classify clips and recordings as OTHER_VIDEO', () => {
    expect(MediaClassifier.classify('C:/Clips/Screen Recording 2026.mp4')).toBe('OTHER_VIDEO');
    expect(MediaClassifier.classify('C:/Videos/gameplay_clip.mp4')).toBe('OTHER_VIDEO');
  });

  it('should default standard feature movies to MOVIE', () => {
    expect(MediaClassifier.classify('C:/Movies/Inception (2010).mp4')).toBe('MOVIE');
    expect(MediaClassifier.classify('C:/Movies/Interstellar.mkv')).toBe('MOVIE');
  });
});
