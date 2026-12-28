import type { CourseSummary, LessonItem } from '../../shared/media-contracts';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import path from 'path';

export type { CourseSummary, LessonItem } from '../../shared/media-contracts';

const COURSE_KEYWORDS = [
  'lecture',
  'lesson',
  'episode',
  'module',
  'chapter',
  'week',
  'session',
  'part',
  'ep',
  'lec',
  'section',
  'tutorial',
  'course'
];

function extractLessonNumber(filename: string): number {
  // Try pattern like "01", "001", "Lesson 01", "Lec_02", "Section 1 - 03"
  const base = path.parse(filename).name;

  // Match numbers preceded or followed by keywords, or leading numbers like "01 - Intro"
  const leadingNumMatch = base.match(/^(\d{1,4})[\s._-]/);
  if (leadingNumMatch) {
    return parseInt(leadingNumMatch[1], 10);
  }

  const keywordNumMatch = base.match(/(?:lecture|lesson|ep|lec|module|chapter|part|week|session)[\s._-]*(\d{1,4})/i);
  if (keywordNumMatch) {
    return parseInt(keywordNumMatch[1], 10);
  }

  const anyNumMatch = base.match(/(\d{1,4})/);
  if (anyNumMatch) {
    return parseInt(anyNumMatch[1], 10);
  }

  return 9999;
}

export class CourseDetectorService {
  async getCourses(profileId?: string): Promise<CourseSummary[]> {
    const whereClause: Prisma.VideoWhereInput = {};
    if (profileId) {
      whereClause.profileId = profileId;
    }

    const videos = await prisma.video.findMany({
      where: whereClause,
      include: {
        watchHistory: {where:{profileId}}
      }
    });

    // Group videos by parent folder
    const folderGroups = new Map<string, typeof videos>();

    for (const v of videos) {
      const folderPath = v.folder || (v.filePath ? path.dirname(v.filePath) : 'Unknown');
      if (!folderGroups.has(folderPath)) {
        folderGroups.set(folderPath, []);
      }
      folderGroups.get(folderPath)!.push(v);
    }

    const courses: CourseSummary[] = [];

    for (const [folderPath, folderVideos] of folderGroups.entries()) {
      // Must have at least 2 videos or contain course keywords
      const folderName = path.basename(folderPath);
      const isCourseFolder =
        folderVideos.length >= 2 ||
        COURSE_KEYWORDS.some((kw) => folderName.toLowerCase().includes(kw)) ||
        folderVideos.some((v) => COURSE_KEYWORDS.some((kw) => (v.title || v.filePath).toLowerCase().includes(kw)));

      if (!isCourseFolder) continue;

      // Map lessons and sort in order
      const lessons: LessonItem[] = folderVideos.map((v) => {
        const history = v.watchHistory?.[0];
        const lastPosition = history?.lastPosition ?? 0;
        const duration = v.duration || history?.duration || 0;
        const completed = history?.completed ?? false;
        const watchPercentage = duration > 0 ? Math.min(100, Math.round((lastPosition / duration) * 100)) : 0;
        const filename = path.basename(v.filePath || v.title);
        const lessonIndex = extractLessonNumber(filename);

        return {
          id: v.id,
          title: v.title || filename,
          filePath: v.filePath,
          duration,
          lessonIndex,
          moduleName: path.dirname(v.filePath) !== folderPath ? path.basename(path.dirname(v.filePath)) : undefined,
          completed,
          lastPosition,
          watchPercentage
        };
      });

      lessons.sort((a, b) => a.lessonIndex - b.lessonIndex);

      const totalLessons = lessons.length;
      const totalDurationSecs = lessons.reduce((acc, curr) => acc + curr.duration, 0);
      const completedLessonsCount = lessons.filter((l) => l.completed).length;
      const completionPercentage = totalLessons > 0 ? Math.round((completedLessonsCount / totalLessons) * 100) : 0;

      const remainingTimeSecs = lessons.reduce((acc, curr) => {
        if (curr.completed) return acc;
        return acc + Math.max(0, curr.duration - curr.lastPosition);
      }, 0);

      // Determine current, next, and previous lesson
      let currentLesson: LessonItem | undefined = lessons.find((l) => !l.completed && l.lastPosition > 0);
      if (!currentLesson) {
        currentLesson = lessons.find((l) => !l.completed) || lessons[0];
      }

      const currentIndex = currentLesson ? lessons.findIndex((l) => l.id === currentLesson!.id) : -1;
      const previousLesson = currentIndex > 0 ? lessons[currentIndex - 1] : undefined;
      const nextLesson = currentIndex >= 0 && currentIndex < lessons.length - 1 ? lessons[currentIndex + 1] : undefined;

      courses.push({
        id: Buffer.from(folderPath).toString('hex').slice(0, 16),
        courseTitle: folderName,
        folderPath,
        totalLessons,
        totalDurationSecs,
        completedLessonsCount,
        completionPercentage,
        remainingTimeSecs,
        currentLesson,
        nextLesson,
        previousLesson,
        lessons
      });
    }

    courses.sort((a, b) => b.totalLessons - a.totalLessons);
    return courses;
  }
}

export const courseDetectorService = new CourseDetectorService();
