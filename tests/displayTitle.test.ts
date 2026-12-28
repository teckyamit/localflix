import { describe, it, expect } from 'vitest';
import { formatDisplayTitle, isNoisyTitle, parseDisplayTitle } from '../src/shared/displayTitle';

describe('shared conservative display title formatter', () => {
  it('cleans the reference release filename while keeping title and year', () => {
    expect(
      formatDisplayTitle('Vikram_Vedha_2022_JIO_Hindi_ORG_720p_HDRip_x264.mkv')
    ).toBe('Vikram Vedha (2022)');
  });

  it('strips leading release site prefixes and trailing group tags', () => {
    expect(
      formatDisplayTitle('www.movieliv.cc_Vikram_Vedha_2022_Hindi_ORG_720p_HDRip_x264.mkv')
    ).toBe('Vikram Vedha (2022)');
    expect(
      formatDisplayTitle('[www.example.cc] Sample.Movie.2023.Dual.Audio.Hindi.1080p.WEB-DL.x264-PSA.mkv')
    ).toBe('Sample Movie (2023)');
  });

  it('preserves meaningful numeric and year titles', () => {
    expect(formatDisplayTitle('1917.mkv')).toBe('1917');
    expect(formatDisplayTitle('1917.2019.1080p.BluRay.x264.mkv')).toBe('1917 (2019)');
    expect(formatDisplayTitle('2012.mp4')).toBe('2012');
    expect(formatDisplayTitle('2012_720p_HDRip.mkv')).toBe('2012');
    expect(formatDisplayTitle('3_Idiots_2009_1080p_BluRay.mkv')).toBe('3 Idiots (2009)');
    expect(formatDisplayTitle('Article_15_2019_720p_WEB-DL.mkv')).toBe('Article 15 (2019)');
    expect(formatDisplayTitle('Blade_Runner_2049_2017_1080p.mkv')).toBe('Blade Runner 2049 (2017)');
    expect(formatDisplayTitle('Blade_Runner_2049_1080p.mkv')).toBe('Blade Runner 2049');
  });

  it('preserves sequels, TV episode codes, and language words inside real titles', () => {
    expect(formatDisplayTitle('Dhoom_3_2013_720p.mp4')).toBe('Dhoom 3 (2013)');
    expect(formatDisplayTitle('KGF_Chapter_2_2022_Hindi_1080p.mkv')).toBe('KGF Chapter 2 (2022)');
    expect(formatDisplayTitle('Hindi_Medium_2017_720p.mkv')).toBe('Hindi Medium (2017)');
    expect(formatDisplayTitle('Hindi_Medium_720p.mkv')).toBe('Hindi Medium');
    expect(formatDisplayTitle('Sample_Title_Hindi_720p.mkv')).toBe('Sample Title');
    expect(formatDisplayTitle('Show.Name.S01E01.720p.WEB-DL.x264.mkv')).toBe('Show Name S01E01');
    expect(formatDisplayTitle('Show.Name.s02e10.Pilot.1080p.mkv')).toBe('Show Name S02E10 Pilot');
  });

  it('preserves Unicode, Devanagari, and Study lecture numbering', () => {
    expect(formatDisplayTitle('व्याख्यान 01 परिचय.mp4', { kind: 'study' })).toBe('व्याख्यान 01 परिचय');
    expect(formatDisplayTitle('Lecture 1.2 IPv4 Fragmentation 1080p.mp4', { kind: 'study' })).toBe(
      'Lecture 1.2 IPv4 Fragmentation'
    );
    expect(formatDisplayTitle('GATE 2027 Python 3.12 Intro.mp4', { kind: 'study' })).toBe(
      'GATE 2027 Python 3.12 Intro'
    );
    expect(formatDisplayTitle('रात बाकी 2023 720p x264.mkv')).toBe('रात बाकी (2023)');
  });

  it('prefers trusted clean metadata titles without altering casing or acronyms', () => {
    expect(formatDisplayTitle('The Dark Knight')).toBe('The Dark Knight');
    expect(formatDisplayTitle('M3GAN')).toBe('M3GAN');
    expect(formatDisplayTitle('F1')).toBe('F1');
    expect(formatDisplayTitle('U.S. Marshals')).toBe('U.S. Marshals');
    expect(isNoisyTitle('Vikram.Vedha')).toBe(true);
    expect(isNoisyTitle('The Dark Knight')).toBe(false);
  });

  it('normalizes all-lowercase filenames and preserves raw input', () => {
    const parsed = parseDisplayTitle('inception_2010_1080p_bluray.mkv');
    expect(parsed.title).toBe('Inception (2010)');
    expect(parsed.year).toBe('2010');
    expect(parsed.raw).toBe('inception_2010_1080p_bluray.mkv');
  });

  it('falls back safely when empty or missing', () => {
    expect(formatDisplayTitle('', { fileName: 'Sample_Film.mp4' })).toBe('Sample Film');
    expect(formatDisplayTitle('')).toBe('Untitled');
  });
});
