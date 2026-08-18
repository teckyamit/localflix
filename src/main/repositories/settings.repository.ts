import { prisma } from '../server';

export class SettingsRepository {
  async get() {
    return prisma.settings.upsert({
      where: { id: 'global_settings' },
      update: {},
      create: {
        id: 'global_settings',
        theme: 'dark',
        language: 'en',
        playbackSpeed: 1.0,
        volume: 0.8,
        shuffle: false,
        repeat: false,
        onboardingCompleted: false,
        onboardingStep: 0,
        onboardingSkipped: false,
        tooltipsEnabled: true,
        autoScan: true,
        startupScan: true,
        continueWatchingEnabled: true,
        accentColor: 'red',
        thumbnailSize: 'medium',
        gridSize: 'medium',
      },
    });
  }

  async update(data: {
    theme?: string;
    language?: string;
    defaultFolder?: string | null;
    playbackSpeed?: number;
    volume?: number;
    shuffle?: boolean;
    repeat?: boolean;
    onboardingCompleted?: boolean;
    onboardingStep?: number;
    onboardingSkipped?: boolean;
    tooltipsEnabled?: boolean;
    autoScan?: boolean;
    startupScan?: boolean;
    continueWatchingEnabled?: boolean;
    accentColor?: string;
    thumbnailSize?: string;
    gridSize?: string;
  }) {
    return prisma.settings.update({
      where: { id: 'global_settings' },
      data,
    });
  }
}
