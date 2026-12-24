import { readJsonData, writeJsonData } from '@/lib/json-db';
import { DB_ENABLED, connectToDatabase, MongoSettings } from '@/lib/mongodb';

export interface CrmSettings {
  companyName: string;
  supportEmail: string;
  defaultCurrency: string;
  metaAccessToken: string;
  metaVerifyToken: string;
  metaPageId: string;
}

export class SettingsService {
  private static FILENAME = 'settings.json';

  static async getSettings(): Promise<CrmSettings> {
    const defaultSettings: CrmSettings = {
      companyName: 'Acme Enterprise Workspace',
      supportEmail: 'support@acme.com',
      defaultCurrency: 'USD',
      metaAccessToken: '',
      metaVerifyToken: '',
      metaPageId: '',
    };

    if (DB_ENABLED) {
      try {
        await connectToDatabase();
        const settings = await MongoSettings.findOne().lean();
        if (!settings) {
          // Seed default settings to MongoDB
          const seeded = new MongoSettings(defaultSettings);
          await seeded.save();
          return defaultSettings;
        }
        return {
          companyName: settings.companyName,
          supportEmail: settings.supportEmail,
          defaultCurrency: settings.defaultCurrency,
          metaAccessToken: settings.metaAccessToken || '',
          metaVerifyToken: settings.metaVerifyToken || '',
          metaPageId: settings.metaPageId || '',
        };
      } catch (err) {
        // In production a database failure must be loud: the JSON files are read-only/ephemeral there.
        if (process.env.NODE_ENV === 'production') throw err;
        console.warn('MongoDB failed in getSettings. Falling back to JSON database:', err);
      }
    }

    try {
      const settings = await readJsonData<CrmSettings>(this.FILENAME);
      if (!settings || Object.keys(settings).length === 0) {
        await writeJsonData(this.FILENAME, defaultSettings);
        return defaultSettings;
      }
      return { ...defaultSettings, ...settings };
    } catch {
      await writeJsonData(this.FILENAME, defaultSettings);
      return defaultSettings;
    }
  }

  static async updateSettings(data: Partial<CrmSettings>): Promise<CrmSettings> {
    if (DB_ENABLED) {
      try {
        await connectToDatabase();
        let settings = await MongoSettings.findOne();
        if (!settings) {
          settings = new MongoSettings({
            companyName: 'Acme Enterprise Workspace',
            supportEmail: 'support@acme.com',
            defaultCurrency: 'USD',
            metaAccessToken: '',
            metaVerifyToken: '',
            metaPageId: '',
          });
        }
        Object.assign(settings, data);
        await settings.save();
        return {
          companyName: settings.companyName,
          supportEmail: settings.supportEmail,
          defaultCurrency: settings.defaultCurrency,
          metaAccessToken: settings.metaAccessToken || '',
          metaVerifyToken: settings.metaVerifyToken || '',
          metaPageId: settings.metaPageId || '',
        };
      } catch (err) {
        // In production a database failure must be loud: the JSON files are read-only/ephemeral there.
        if (process.env.NODE_ENV === 'production') throw err;
        console.warn('MongoDB failed in updateSettings. Falling back to JSON database:', err);
      }
    }

    const current = await this.getSettings();
    const updated = { ...current, ...data };
    await writeJsonData(this.FILENAME, updated);
    return updated;
  }
}
