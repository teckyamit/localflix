import { describe, it, expect } from 'vitest';
import { parseFileName } from '../src/renderer/src/utils/mediaUtils';

describe('Media Title Multi-Stage Parser Unit Tests', () => {
  it('should parse www.movieliv.cc_Vikram_Vedha_2022_Hindi_ORG_720p_HDRip_x264.mkv correctly', () => {
    const input = 'www.movieliv.cc_Vikram_Vedha_2022_Hindi_ORG_720p_HDRip_x264.mkv';
    const result = parseFileName(input);
    expect(result.title).toBe('Vikram Vedha');
    expect(result.year).toBe('2022');
  });

  it('should parse Movie4Me_R@m_S3tu_2022_WEBRip.mkv correctly', () => {
    const input = 'Movie4Me_R@m_S3tu_2022_WEBRip.mkv';
    const result = parseFileName(input);
    expect(result.title).toBe('Ram Setu');
    expect(result.year).toBe('2022');
  });

  it('should parse Vegamovies_The_Matrix_Resurrections_2021_2160p.mkv correctly', () => {
    const input = 'Vegamovies_The_Matrix_Resurrections_2021_2160p.mkv';
    const result = parseFileName(input);
    expect(result.title).toBe('The Matrix Resurrections');
    expect(result.year).toBe('2021');
  });

  it('should parse www.Movie4Me_Jugjugg_Jeeyo_2022_WEB-DL.mkv correctly', () => {
    const input = 'www.Movie4Me_Jugjugg_Jeeyo_2022_WEB-DL.mkv';
    const result = parseFileName(input);
    expect(result.title).toBe('Jugjugg Jeeyo');
    expect(result.year).toBe('2022');
  });

  it('should never display release site names like [www, [www Movieliv, [www Movie4me', () => {
    const input1 = '[www Movieliv] Sh1va_2020_1080p.mkv';
    expect(parseFileName(input1).title).toBe('Shiva');
    expect(parseFileName(input1).year).toBe('2020');

    const input2 = '[www Movie4me] M1nn@l_Murali_2021_720p.mkv';
    expect(parseFileName(input2).title).toBe('Minnal Murali');
    expect(parseFileName(input2).year).toBe('2021');
  });
});
