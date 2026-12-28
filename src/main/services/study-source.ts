import { prisma } from '../db';
import { describeProfile } from '../workspace';
import { StudyPlaylists } from './study-playlists';
export const studyPlaylists = new StudyPlaylists(
  prisma,
  (p) => describeProfile(p).kind === 'study'
);
