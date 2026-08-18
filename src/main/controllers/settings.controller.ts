import { ipcMain, app } from 'electron';
import { SettingsRepository } from '../repositories/settings.repository';

export class SettingsController {
  private settingsRepository = new SettingsRepository();
  private static hasRegistered = false;

  registerHandlers() {
    if (SettingsController.hasRegistered) return;
    SettingsController.hasRegistered = true;

    try {
      ipcMain.removeHandler('settings:get');
      ipcMain.removeHandler('settings:update');
      ipcMain.removeHandler('settings:set-startup');
    } catch {
    }

    ipcMain.handle('settings:get', async () => {
      return this.settingsRepository.get();
    });

    ipcMain.handle('settings:update', async (_event, data) => {
      try {
        return await this.settingsRepository.update(data);
      } catch (err) {
        console.error('[SettingsController] Failed to update settings:', err);
        return null;
      }
    });

    ipcMain.handle('settings:set-startup', async (_event, enabled: boolean) => {
      try {
        app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
        console.info(`[SettingsController] Configured Windows launch on startup: ${enabled}`);
        return { success: true };
      } catch (err) {
        console.error('[SettingsController] Failed to set login item settings:', err);
        return { success: false, error: (err as Error).message };
      }
    });
  }
}
