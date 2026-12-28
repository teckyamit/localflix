import * as os from 'os';

export type HardwareTier = 'LOW_END' | 'MID_RANGE' | 'HIGH_END';

export interface HardwareAdaptiveConfig {
  tier: HardwareTier;
  cpuCores: number;
  totalMemoryGB: number;
  metadataWorkerConcurrency: number;
  thumbnailWorkerConcurrency: number;
  ipcThrottleMs: number;
  dbQueueBatchSize: number;
  cacheMaxEntries: number;
}

export class AdaptiveHardwareEngine {
  private static instance: AdaptiveHardwareEngine | null = null;
  private config: HardwareAdaptiveConfig;

  public static getInstance(): AdaptiveHardwareEngine {
    if (!AdaptiveHardwareEngine.instance) {
      AdaptiveHardwareEngine.instance = new AdaptiveHardwareEngine();
    }
    return AdaptiveHardwareEngine.instance;
  }

  constructor() {
    this.config = this.detectHardwareAndComputeConfig();
  }

  private detectHardwareAndComputeConfig(): HardwareAdaptiveConfig {
    const cpus = os.cpus();
    const cpuCores = cpus && cpus.length ? cpus.length : 4;
    const totalMemoryBytes = os.totalmem();
    const totalMemoryGB = Math.round(totalMemoryBytes / (1024 * 1024 * 1024));

    let tier: HardwareTier = 'MID_RANGE';
    if (cpuCores <= 4 || totalMemoryGB <= 8) {
      tier = 'LOW_END';
    } else if (cpuCores >= 10 && totalMemoryGB >= 24) {
      tier = 'HIGH_END';
    } else {
      tier = 'MID_RANGE';
    }

    switch (tier) {
      case 'LOW_END':
        return {
          tier: 'LOW_END',
          cpuCores,
          totalMemoryGB,
          metadataWorkerConcurrency: 2,
          thumbnailWorkerConcurrency: 2,
          ipcThrottleMs: 500,
          dbQueueBatchSize: 25,
          cacheMaxEntries: 250,
        };
      case 'HIGH_END':
        return {
          tier: 'HIGH_END',
          cpuCores,
          totalMemoryGB,
          metadataWorkerConcurrency: 8,
          thumbnailWorkerConcurrency: 4,
          ipcThrottleMs: 150,
          dbQueueBatchSize: 100,
          cacheMaxEntries: 1500,
        };
      case 'MID_RANGE':
      default:
        return {
          tier: 'MID_RANGE',
          cpuCores,
          totalMemoryGB,
          metadataWorkerConcurrency: 4,
          thumbnailWorkerConcurrency: 2,
          ipcThrottleMs: 250,
          dbQueueBatchSize: 50,
          cacheMaxEntries: 500,
        };
    }
  }

  public getConfig(): HardwareAdaptiveConfig {
    return this.config;
  }

  public getHardwareTier(): HardwareTier {
    return this.config.tier;
  }
}
