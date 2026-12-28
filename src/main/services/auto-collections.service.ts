import {category,isMusic,mostWatched,playable,resumable} from '../../shared/catalog';
import type {Kind} from '../../shared/organization';
import { missingIds } from '../workspace';
import { prisma } from '../db';

export interface AutoCollection {
  id: string;
  name: string;
  category: string;
  description: string;
  icon: string;
  videoCount: number;
  totalSizeBytes: number;
  totalDurationSecs: number;
  videoIds: string[];
}

export class AutoCollectionsService {
  async getAutoCollections(profileId: string,kind:Kind): Promise<AutoCollection[]> {
    const videos = await prisma.video.findMany({
      where: {profileId},
      include: {
        watchHistory: {where:{profileId}},
        favorites: {where:{profileId}}
      }
    });
    const missing=await missingIds(videos);
    const eligible=playable(videos,profileId,missing,kind);

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const collectionsMap: Record<string, { name: string; category: string; description: string; icon: string; items: typeof videos }> = {
      continue_watching: {
        name: 'Continue Watching',
        category: 'Status',
        description: 'Videos you have started and can resume',
        icon: 'PlayCircle',
        items: eligible.filter(resumable)
      },
      recently_added: {
        name: 'Recently Added',
        category: 'Timeline',
        description: 'Videos imported in the last 30 days',
        icon: 'Sparkles',
        items: eligible.filter((v) => new Date(v.dateAdded) >= thirtyDaysAgo)
      },
      recently_watched: {
        name: 'Recently Watched',
        category: 'Timeline',
        description: 'Videos played recently sorted by watch history',
        icon: 'History',
        items: videos
          .filter((v) => v.watchHistory?.[0]?.lastWatched)
          .sort((a, b) => new Date(b.watchHistory![0].lastWatched).getTime() - new Date(a.watchHistory![0].lastWatched).getTime())
      },
      most_watched: {
        name: 'Most Watched',
        category: 'Popularity',
        description: 'Videos played most frequently',
        icon: 'Flame',
        items: mostWatched(videos,profileId,missing,kind)
      },
      favorites: {
        name: 'Favorites',
        category: 'Library',
        description: 'Videos bookmarked as favorites',
        icon: 'Heart',
        items: videos.filter((v) => v.favorites && v.favorites.length > 0)
      },
      unwatched: {
        name: 'Unwatched',
        category: 'Status',
        description: 'Videos you have not watched yet',
        icon: 'EyeOff',
        items: videos.filter((v) => !v.watchHistory?.[0] || (v.watchHistory[0].lastPosition <= 5 && !v.watchHistory[0].completed))
      },
      completed: {
        name: 'Completed',
        category: 'Status',
        description: 'Videos you have finished watching',
        icon: 'CheckCircle2',
        items: videos.filter((v) => v.watchHistory?.[0]?.completed)
      },
      movies: {
        name: 'Movies',
        category: 'Media Type',
        description: 'Feature films and standalone movies',
        icon: 'Film',
        items: videos.filter((v) => category(v,kind)==='MOVIE')
      },
      tv_shows: {
        name: 'TV Shows & Series',
        category: 'Media Type',
        description: 'Serial episodes and television content',
        icon: 'Tv',
        items: videos.filter((v) => category(v,kind)==='TV_SHOW')
      },
      courses: {
        name: 'Educational Courses',
        category: 'Media Type',
        description: 'Lectures, tutorials, and course series',
        icon: 'GraduationCap',
        items: videos.filter((v) => category(v,kind)==='COURSE')
      },
      documentaries: {
        name: 'Documentaries',
        category: 'Media Type',
        description: 'Documentary films and educational features',
        icon: 'Globe',
        items: videos.filter((v) => v.mediaType === 'DOCUMENTARY' || v.genre?.toLowerCase().includes('doc'))
      },
      music_videos: {
        name: 'Music Videos',
        category: 'Media Type',
        description: 'Music performances and clips',
        icon: 'Music2',
        items: videos.filter((v) => kind==='entertainment'&&isMusic(v))
      },
      large_files: {
        name: 'Large Files (>1 GB)',
        category: 'Storage',
        description: 'Videos taking up significant storage space',
        icon: 'HardDrive',
        items: videos.filter((v) => v.size >= 1024 * 1024 * 1024)
      },
      four_k: {
        name: '4K Ultra HD',
        category: 'Quality',
        description: 'Videos in 4K resolution (2160p or higher)',
        icon: 'Zap',
        items: videos.filter((v) => v.resolution === '2160p' || v.resolution === '4K' || (v.resolution && v.resolution.includes('2160')))
      },
      short_videos: {
        name: 'Short Videos (<5 mins)',
        category: 'Duration',
        description: 'Quick watch videos under 5 minutes',
        icon: 'Clock',
        items: videos.filter((v) => v.duration > 0 && v.duration < 300)
      },
      long_videos: {
        name: 'Long Videos (>60 mins)',
        category: 'Duration',
        description: 'Feature length videos over 1 hour',
        icon: 'Hourglass',
        items: videos.filter((v) => v.duration >= 3600)
      }
    };

    const collections: AutoCollection[] = [];
    for (const [id, meta] of Object.entries(collectionsMap)) {
      if (meta.items.length > 0) {
        const totalSizeBytes = meta.items.reduce((acc, curr) => acc + (curr.size || 0), 0);
        const totalDurationSecs = meta.items.reduce((acc, curr) => acc + (curr.duration || 0), 0);
        collections.push({
          id,
          name: meta.name,
          category: meta.category,
          description: meta.description,
          icon: meta.icon,
          videoCount: meta.items.length,
          totalSizeBytes,
          totalDurationSecs,
          videoIds: meta.items.map((item) => item.id)
        });
      }
    }

    return collections;
  }
}

export const autoCollectionsService = new AutoCollectionsService();
