export const IPC_CHANNELS = {
  PING: 'ipc:ping',
  SELECT_FOLDER: 'media:select-folder',
  SCAN_FOLDER: 'media:scan-folder',
  GET_LIBRARY: 'media:get-library',
  GET_PROGRESS: 'store:get-progress',
  SAVE_PROGRESS: 'store:save-progress',
} as const;

export type IpcChannel = typeof IPC_CHANNELS[keyof typeof IPC_CHANNELS];
