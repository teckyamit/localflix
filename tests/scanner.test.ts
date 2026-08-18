import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ScannerService } from '../src/main/services/scanner.service';

vi.mock('../src/main/services/pipeline/scan-pipeline-engine', () => {
  return {
    ScanPipelineEngine: {
      getInstance: vi.fn().mockReturnValue({
        startScan: vi.fn().mockResolvedValue({ count: 2, totalSize: 2000 }),
      }),
    },
  };
});

describe('ScannerService Unit Tests', () => {
  let scannerService: ScannerService;

  beforeEach(() => {
    vi.clearAllMocks();
    scannerService = new ScannerService();
  });

  it('should scan directory recursively and return file count and total size', async () => {
    const progressSpy = vi.fn();
    const result = await scannerService.scanFolder('mock-profile-id', 'C:\\test_folder', progressSpy);

    expect(result.count).toBe(2);
    expect(result.totalSize).toBe(2000);
    expect(progressSpy).toHaveBeenCalledWith(2, 2, 'C:\\test_folder');
  });

  it('should broadcast progress when mainWindow is available', () => {
    const mockWebContents = { send: vi.fn() };
    const mockWindow = {
      isDestroyed: vi.fn().mockReturnValue(false),
      webContents: mockWebContents,
    };

    ScannerService.broadcastProgress(mockWindow, 5, 10, 'sample.mp4');
    expect(mockWebContents.send).toHaveBeenCalledWith('media:scan-progress', {
      current: 5,
      total: 10,
      file: 'sample.mp4',
    });
  });
});
