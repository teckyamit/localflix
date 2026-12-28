import { app } from 'electron';
import { handle } from '../ipc';
import { prisma } from '../db';

const extras = new Set([
  'closeAction',
  'minimizeToTray',
  'autoPlayNext',
  'hardwareAcceleration',
  'dontShowQuickStart',
  'developerMode',
  'enableBackgroundPlayback',
]);
const allowed = new Set([
  'theme',
  'language',
  'defaultFolder',
  'playbackSpeed',
  'volume',
  'shuffle',
  'repeat',
  'onboardingCompleted',
  'onboardingStep',
  'onboardingSkipped',
  'tooltipsEnabled',
  'autoScan',
  'startupScan',
  'continueWatchingEnabled',
  'accentColor',
  'thumbnailSize',
  'gridSize',
]);
const where = { id: 'global_settings' };

export class SettingsController {
  closeAction = 'ask';
  async read() {
    const row = await prisma.settings.findUnique({ where });
    const preferences: Record<string, unknown> = JSON.parse(row?.preferences || '{}');
    this.closeAction = String(preferences.closeAction || 'ask');
    const scoped=preferences['profile:'+row?.activeProfileId] as Record<string,unknown>|undefined
    return { ...row, ...preferences,...scoped };
  }

  async registerHandlers() {
    await this.read();
    handle('settings:get', () => this.read());
    handle('settings:update', async (_event, input: Record<string, unknown>) => {
      await prisma.$transaction(async (tx) => {
        const row = await tx.settings.findUnique({ where });
        const prefs: Record<string, unknown> = JSON.parse(row?.preferences || '{}');
        const fields: Record<string, string | boolean | number> = {};
        for (const [key, value] of Object.entries(input)) {
          if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')
            continue;
          if(['theme','accentColor','playbackSpeed','autoPlayNext','shuffle','repeat','volume','gridSize','thumbnailSize'].includes(key)&&row?.activeProfileId){
            const scope='profile:'+row.activeProfileId;
            prefs[scope]={...(prefs[scope] as Record<string,unknown>),[key]:value};
          } else if (allowed.has(key)) fields[key] = value;
          else if (extras.has(key)) prefs[key] = value;
        }
        const data = { ...fields, preferences: JSON.stringify(prefs) };
        await tx.settings.upsert({ where, create: { ...where, ...data }, update: data });
      });
      await this.read();
      return { success: true };
    });
    handle('settings:set-startup', (_event, enabled: boolean) => {
      const target = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
      app.setLoginItemSettings({ openAtLogin: enabled === true, path: target });
      return { success: true };
    });
  }
}
