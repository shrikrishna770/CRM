import { NextResponse } from 'next/server';
import { SettingsService } from '@/services/settingsService';
import { requireUser } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request);
    if (auth.error) return auth.error;
    const settings = await SettingsService.getSettings();
    // Meta credentials are admin-only; everyone else gets the harmless company fields.
    if (auth.user.role !== 'admin') {
      const { metaAccessToken, metaVerifyToken, metaPageId, ...safeSettings } = settings;
      return NextResponse.json({ settings: safeSettings });
    }
    return NextResponse.json({ settings });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to fetch settings' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireUser(request, ['admin']);
    if (auth.error) return auth.error;
    const body = await request.json();
    const { role: _ignored, ...settingsData } = body;

    const updated = await SettingsService.updateSettings(settingsData);
    return NextResponse.json({
      message: 'Settings updated successfully',
      settings: updated,
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to update settings' },
      { status: 500 }
    );
  }
}
