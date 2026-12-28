import path from 'path';
import { prisma } from '../db';
import {searchForProfile} from '../workspace';
import {category, type Category} from '../../shared/catalog';
import type {Kind} from '../../shared/organization';

export interface SearchResultItem {
  id: string;
  type: 'video' | 'course' | 'playlist' | 'folder' | 'tag' | 'setting' | 'developer' | 'command';
  title: string;
  subtitle?: string;
  description?: string;
  filePath?: string;
  posterPath?: string;
  thumbnail?: string;
  duration?: number;
  progressPercent?: number;
  resolution?: string;
  rating?: number;
  tags?: string[];
  lastWatched?: string;
  actionPayload?: Record<string, unknown>;
  score?: number;
  category?:Category;
  favorite?:boolean;
  completed?:boolean;
  position?:number;
  matchedFields?: string[];
}

export interface NaturalLanguageFilter {
  queryText: string;
  durationMinSeconds?: number;
  durationMaxSeconds?: number;
  sizeMinBytes?: number;
  sizeMaxBytes?: number;
  minYear?: number;
  maxYear?: number;
  resolution?: string;
  language?: string;
  isFavorite?: boolean;
  isUnwatched?: boolean;
  isIncomplete?: boolean;
  isCompleted?: boolean;
  isCourse?: boolean;
  isMovie?: boolean;
  isTvShow?: boolean;
  watchedDaysAgoMax?: number;
}

export interface SearchResponse {
  query: string;
  executionTimeMs: number;
  totalResults: number;
  didYouMean?: string;
  naturalLanguageFilters?: NaturalLanguageFilter;
  categories: {
    videos: SearchResultItem[];
    courses: SearchResultItem[];
    playlists: SearchResultItem[];
    folders: SearchResultItem[];
    tags: SearchResultItem[];
    settings: SearchResultItem[];
    developer: SearchResultItem[];
    commands: SearchResultItem[];
  };
  suggestedTags: string[];
  nearbyMatches: SearchResultItem[];
}

class TrieNode {
  children: Map<string, TrieNode> = new Map();
  isEndOfWord = false;
  word?: string;
}

export class UniversalSearchService {
  private invertedIndex: Map<string, Set<string>> = new Map();
  private documentStore: Map<string, SearchResultItem> = new Map();
  private vocabulary: Set<string> = new Set();
  private trieRoot: TrieNode = new TrieNode();

  private indexedProfile?:string;
  private buildQueue=Promise.resolve();
  private isIndexed = false;
  private lastIndexTime = 0;

  constructor() {}

  /** Build or update inverted index across all database records */
  public async buildSearchIndex(profileId: string,kind:Kind): Promise<{ indexedCount: number; buildTimeMs: number }> {
    const previous=this.buildQueue;
    let release!:()=>void;
    this.buildQueue=new Promise<void>(resolve=>{release=resolve;});
    await previous;
    this.isIndexed=false;
    this.indexedProfile=profileId;
    const startTime = Date.now();
    this.invertedIndex.clear();
    this.documentStore.clear();
    this.vocabulary.clear();
    this.trieRoot = new TrieNode();

    try {
      // 1. Index Videos
      const videos = await prisma.video.findMany({
        where: profileId ? { profileId } : undefined,
        include: {
          favorites: {where:{profileId}},
          watchHistory: {where:{profileId}},
          tags: { where: { tag: { profileId } }, include: { tag: true } }
        }
      });

      for (const v of videos) {
        const fileName = v.filePath ? path.basename(v.filePath) : v.title;
        const history = v.watchHistory?.[0];

        const item: SearchResultItem = {
          id: v.id,
          type:'video',category:category(v,kind),favorite:v.favorites.length>0,completed:history?.completed,position:history?.lastPosition,
          title: v.title || fileName,
          subtitle: fileName,
          description: undefined,
          filePath: v.filePath,
          posterPath: undefined,
          thumbnail: v.thumbnail || undefined,
          duration: v.duration || undefined,
          resolution: v.resolution || undefined,
          rating: 0,
          tags: v.tags.map((t) => t.tag.name),
          lastWatched: history?.lastWatched ? new Date(history.lastWatched).toISOString() : undefined,
          progressPercent: history?.duration && history.duration > 0
            ? Math.round((history.lastPosition / history.duration) * 100)
            : 0,
          actionPayload: { videoId: v.id, filePath: v.filePath }
        };

        this.indexDocument(item, [
          v.title,
          fileName,
          v.filePath,
          v.genre,
          v.artist,
          v.album,
          v.resolution,
          v.codec,
          category(v,kind),
          v.year ? String(v.year) : '',
          ...v.tags.map((t) => t.tag.name)
        ]);
      }

      // 2. Index Courses
      const courseFolders = await prisma.folder.findMany({
        where: { profileId,path: { contains: 'course' } }
      }).catch(() => []);

      for (const f of courseFolders) {
        const courseItem: SearchResultItem = {
          id: `course-${f.id}`,
          type: 'course',
          title: f.name || f.path.split(/[\\/]/).pop() || 'Educational Course',
          subtitle: f.path,
          filePath: f.path,
          actionPayload: { folderId: f.id, folderPath: f.path }
        };
        this.indexDocument(courseItem, [courseItem.title, f.path]);
      }

      // 3. Index Playlists
      const playlists = await prisma.playlist.findMany({
        where: profileId ? { profileId } : undefined
      });

      for (const p of playlists) {
        const playlistItem: SearchResultItem = {
          id: `playlist-${p.id}`,
          type: 'playlist',
          title: p.name,
          subtitle: p.description || 'Custom Media Playlist',
          description: p.description || undefined,
          actionPayload: { playlistId: p.id }
        };
        this.indexDocument(playlistItem, [p.name, p.description || '']);
      }

      // 4. Index Tags
      const tags = await prisma.tag.findMany({
        where: profileId ? { profileId } : undefined
      });

      for (const t of tags) {
        const tagItem: SearchResultItem = {
          id: `tag-${t.id}`,
          type: 'tag',
          title: t.name,
          subtitle: 'Library Tag',
          actionPayload: { tagId: t.id, tagName: t.name }
        };
        this.indexDocument(tagItem, [t.name]);
      }

      // 5. Index System Settings & Actions
      const settingsCommands: SearchResultItem[] = [
        { id: 'cmd-settings', type: 'command', title: 'Open Settings', subtitle: 'System preferences & application config', actionPayload: { route: '/settings' } },
        { id: 'cmd-stats', type: 'command', title: 'Open Statistics', subtitle: 'Analytics, watch time & database storage', actionPayload: { route: '/statistics' } },
        { id: 'cmd-devhub', type: 'command', title: 'Open Developer Hub', subtitle: 'Living documentation & release notes', actionPayload: { route: '/developer-hub' } },
        { id: 'cmd-learning', type: 'command', title: 'Open Learning Hub', subtitle: 'Course progress & study goals', actionPayload: { route: '/learning-hub' } },
        { id: 'cmd-scan', type: 'command', title: 'Scan Library Folders', subtitle: 'Trigger background media scan', actionPayload: { action: 'SCAN_LIBRARY' } },
        { id: 'cmd-health', type: 'command', title: 'Library Diagnostics', subtitle: 'Run broken thumbnail & missing file scan', actionPayload: { route: '/library-health' } },
        { id: 'cmd-duplicates', type: 'command', title: 'Duplicate Detector', subtitle: 'Find & resolve duplicate videos', actionPayload: { action: 'OPEN_DUPLICATES' } },
        { id: 'cmd-theme', type: 'command', title: 'Toggle Theme', subtitle: 'Switch between Dark and Light mode', actionPayload: { action: 'TOGGLE_THEME' } }
      ];

      for (const cmd of settingsCommands) {
        this.indexDocument(cmd, [cmd.title, cmd.subtitle || '']);
      }

      const buildTimeMs = Date.now() - startTime;
      this.isIndexed = true;
      this.lastIndexTime = Date.now();

      (await searchForProfile(profileId)).updateIndexStats(buildTimeMs);
      console.info(`[UniversalSearch] Search index built with ${this.documentStore.size} items in ${buildTimeMs}ms.`);

      return { indexedCount: this.documentStore.size, buildTimeMs };
    } catch (err) {
      console.error('[UniversalSearch] Error building search index:', err);
      return { indexedCount: 0, buildTimeMs: Date.now() - startTime };
    } finally {release();}
  }

  public suggestions(prefix:string,profileId?:string){return this.indexedProfile===profileId&&this.isIndexed?this.getAutocompleteSuggestions(prefix):[];}
  private indexDocument(item: SearchResultItem, textFields: (string | undefined | null)[]) {
    this.documentStore.set(item.id, item);

    const tokens = new Set<string>();
    for (const field of textFields) {
      if (!field) continue;
      const normalizedTokens = field
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 0);

      for (const token of normalizedTokens) {
        tokens.add(token);
        this.vocabulary.add(token);
        this.insertTrie(token);
      }
    }

    for (const token of tokens) {
      if (!this.invertedIndex.has(token)) {
        this.invertedIndex.set(token, new Set());
      }
      this.invertedIndex.get(token)!.add(item.id);
    }
  }

  private insertTrie(word: string) {
    let node = this.trieRoot;
    for (const char of word) {
      if (!node.children.has(char)) {
        node.children.set(char, new TrieNode());
      }
      node = node.children.get(char)!;
    }
    node.isEndOfWord = true;
    node.word = word;
  }

  /** Sub-5ms Autocomplete Prefix Trie Lookup */
  public getAutocompleteSuggestions(prefix: string, limit: number = 8): string[] {
    if (!prefix || !prefix.trim()) return [];
    const cleanPrefix = prefix.toLowerCase().trim();
    let node = this.trieRoot;

    for (const char of cleanPrefix) {
      if (!node.children.has(char)) return [];
      node = node.children.get(char)!;
    }

    const results: string[] = [];
    const collect = (curr: TrieNode) => {
      if (results.length >= limit) return;
      if (curr.isEndOfWord && curr.word) {
        results.push(curr.word);
      }
      for (const child of curr.children.values()) {
        collect(child);
      }
    };
    collect(node);
    return results;
  }

  /** Damerau-Levenshtein Typo Distance Matching */
  private getFuzzyCorrection(word: string): string | undefined {
    if (word.length < 3) return undefined;
    let closestWord: string | undefined = undefined;
    let minDistance = 3;

    for (const vocabWord of this.vocabulary) {
      if (Math.abs(vocabWord.length - word.length) > 2) continue;
      const dist = this.damerauLevenshteinDistance(word, vocabWord);
      if (dist < minDistance && dist > 0) {
        minDistance = dist;
        closestWord = vocabWord;
      }
    }

    return closestWord;
  }

  private damerauLevenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];
    for (let i = 0; i <= a.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= b.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + cost);
        }
      }
    }

    return matrix[a.length][b.length];
  }

  /** Natural Language Query Parser */
  private parseNaturalLanguageQuery(query: string): { filter: NaturalLanguageFilter; cleanSearchQuery: string } {
    const qLower = query.toLowerCase();
    const filter: NaturalLanguageFilter = { queryText: query };
    let cleanTokens = query.split(/\s+/);

    // Duration rules
    if (qLower.includes('longer than 10 hours') || qLower.includes('> 10h')) {
      filter.durationMinSeconds = 36000;
    } else if (qLower.includes('longer than 20 minutes') || qLower.includes('> 20m')) {
      filter.durationMinSeconds = 1200;
    } else if (qLower.includes('short') || qLower.includes('< 10m')) {
      filter.durationMaxSeconds = 600;
    }

    // Resolution rules
    if (qLower.includes('4k')) filter.resolution = '4K';
    else if (qLower.includes('1080p') || qLower.includes('full hd')) filter.resolution = '1080p';
    else if (qLower.includes('720p') || qLower.includes('hd')) filter.resolution = '720p';

    // Size rules
    if (qLower.includes('larger than 5gb') || qLower.includes('> 5gb')) filter.sizeMinBytes = 5 * 1024 * 1024 * 1024;
    else if (qLower.includes('larger than 2gb') || qLower.includes('> 2gb')) filter.sizeMinBytes = 2 * 1024 * 1024 * 1024;

    // Status & Year rules
    if (qLower.includes('unwatched')) filter.isUnwatched = true;
    if (qLower.includes('incomplete') || qLower.includes('in progress') || qLower.includes('continue watching')) filter.isIncomplete = true;
    if (qLower.includes('completed')) filter.isCompleted = true;
    if (qLower.includes('favorites') || qLower.includes('my favorites')) filter.isFavorite = true;
    if (qLower.includes('released after 2022') || qLower.includes('after 2022')) filter.minYear = 2023;

    // Categories
    if (/\bcourses\b/.test(qLower)) filter.isCourse=true;
    if (/\bmovies\b/.test(qLower)) filter.isMovie=true;
    if (/\btv shows?\b/.test(qLower)) filter.isTvShow=true;

    // Remove parsed natural language triggers from clean search query
    const stopwords = ['longer', 'than', 'hours', 'minutes', 'videos', 'watched', 'courses', 'movies', 'larger', 'GB', 'unwatched', 'incomplete', 'favorite', 'favorites', 'after'];
    cleanTokens = cleanTokens.filter((t) => !stopwords.includes(t.toLowerCase()));

    return {
      filter,
      cleanSearchQuery: cleanTokens.join(' ').trim()
    };
  }

  /** Sub-50ms Universal Search Execution */
  public async executeSearch(query: string, profileId: string,kind:Kind): Promise<SearchResponse> {
    const startTime = Date.now();

    if (!this.isIndexed || this.indexedProfile!==profileId || Date.now() - this.lastIndexTime > 60000) {
      await this.buildSearchIndex(profileId,kind);
    }

    if (!this.isIndexed || this.indexedProfile!==profileId)throw Error('Search index changed');
    if (!query || !query.trim()) {
      return this.getEmptySearchResponse(startTime);
    }

    const { filter: nlFilter, cleanSearchQuery } = this.parseNaturalLanguageQuery(query);
    const queryTokens = (cleanSearchQuery || query)
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 0);

    const matchingDocIds = new Set<string>();
    let typoSuggestion: string | undefined = undefined;
    const typoCorrections: string[] = [];

    for (const token of queryTokens) {
      // Direct token match
      if (this.invertedIndex.has(token)) {
        for (const docId of this.invertedIndex.get(token)!) {
          matchingDocIds.add(docId);
        }
      } else {
        // Prefix matching via Trie
        const prefixes = this.getAutocompleteSuggestions(token, 5);
        for (const p of prefixes) {
          if (this.invertedIndex.has(p)) {
            for (const docId of this.invertedIndex.get(p)!) {
              matchingDocIds.add(docId);
            }
          }
        }

        // Fuzzy typo match
        const corrected = this.getFuzzyCorrection(token);
        if (corrected) {
          typoCorrections.push(corrected);
          if (this.invertedIndex.has(corrected)) {
            for (const docId of this.invertedIndex.get(corrected)!) {
              matchingDocIds.add(docId);
            }
          }
        }
      }
    }

    if (typoCorrections.length > 0) {
      typoSuggestion = typoCorrections.join(' ');
    }

    const categories = {
      videos: [] as SearchResultItem[],
      courses: [] as SearchResultItem[],
      playlists: [] as SearchResultItem[],
      folders: [] as SearchResultItem[],
      tags: [] as SearchResultItem[],
      settings: [] as SearchResultItem[],
      developer: [] as SearchResultItem[],
      commands: [] as SearchResultItem[]
    };

    const onlyCategory=/^(?:movies|courses|tv shows?|favorites|completed|unwatched|incomplete)$/i.test(query.trim());
    if(onlyCategory)for(const [id,item] of this.documentStore)if(item.type==='video')matchingDocIds.add(id);
    let totalCount = 0;

    for (const docId of matchingDocIds) {
      const item = this.documentStore.get(docId);
      if (!item) continue;

      // Apply natural language filter rules
      if (nlFilter.durationMinSeconds && (item.duration || 0) < nlFilter.durationMinSeconds) continue;
      if (nlFilter.durationMaxSeconds && (item.duration || 0) > nlFilter.durationMaxSeconds) continue;
      if (nlFilter.resolution && item.resolution && !item.resolution.toLowerCase().includes(nlFilter.resolution.toLowerCase())) continue;
      if(nlFilter.isMovie&&item.category!=='MOVIE')continue;
      if(nlFilter.isTvShow&&item.category!=='TV_SHOW')continue;
      if(nlFilter.isCourse&&item.category!=='COURSE'&&item.type!=='course')continue;
      if(nlFilter.isFavorite&&!item.favorite)continue;
      if(nlFilter.isUnwatched&&(item.type!=='video'||item.completed||item.position))continue;
      if(nlFilter.isIncomplete&&(!item.position||item.completed))continue;
      if(nlFilter.isCompleted&&!item.completed)continue;

      totalCount++;

      switch (item.type) {
        case 'video': categories.videos.push(item); break;
        case 'course': categories.courses.push(item); break;
        case 'playlist': categories.playlists.push(item); break;
        case 'folder': categories.folders.push(item); break;
        case 'tag': categories.tags.push(item); break;
        case 'setting': categories.settings.push(item); break;
        case 'developer': categories.developer.push(item); break;
        case 'command': categories.commands.push(item); break;
      }
    }

    const executionTimeMs = Date.now() - startTime;
    // Only submitted queries enter history. Live suggestions can include partial input.

    const suggestedTags = Array.from(this.vocabulary).filter((w) => w.length > 4).slice(0, 8);
    const nearbyMatches = Array.from(this.documentStore.values()).slice(0, 4);

    return {
      query,
      executionTimeMs,
      totalResults: totalCount,
      didYouMean: typoSuggestion !== query ? typoSuggestion : undefined,
      naturalLanguageFilters: nlFilter,
      categories,
      suggestedTags,
      nearbyMatches
    };
  }

  private getEmptySearchResponse(startTime: number): SearchResponse {
    const allDocs = Array.from(this.documentStore.values());
    const nearbyMatches = allDocs.slice(0, 6);
    const suggestedTags = Array.from(this.vocabulary).filter((w) => w.length > 4).slice(0, 10);

    return {
      query: '',
      executionTimeMs: Date.now() - startTime,
      totalResults: 0,
      categories: {
        videos: [],
        courses: [],
        playlists: [],
        folders: [],
        tags: [],
        settings: [],
        developer: [],
        commands: allDocs.filter((d) => d.type === 'command')
      },
      suggestedTags,
      nearbyMatches
    };
  }
}

// A new instance isolates in-flight reads from other profiles and mutations.
let current:{id:string;revision:number;index:UniversalSearchService}|undefined;
export function searchIndex(id:string,revision:number){
  if(!current||current.id!==id||current.revision!==revision)current={id,revision,index:new UniversalSearchService()};
  return current.index;
}
