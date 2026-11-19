import axios from 'axios';
import { notificationsApiBase, sessionRequest } from './inbox';

/** One setting as the notifications service describes it (src/widgetSettings.ts there). */
export type ServerWidgetSetting = {
  key: string;
  type: 'select' | 'switch';
  title: string;
  description?: string;
  options?: { value: string; label: string }[];
  default: string | boolean;
};

export type ServerWidgetItem = {
  id: string;
  title: string;
  description?: string;
  preview: unknown;
  settings: ServerWidgetSetting[];
};

export type WidgetGallerySettings = { center?: string; patient_name?: boolean | string; theme?: string };

/** The widget page's catalog, previews drawn with the user's own data and these settings (the user's own login). */
export async function getWidgetGallery(settings: WidgetGallerySettings = {}): Promise<ServerWidgetItem[]> {
  const params: Record<string, string> = {};
  if (settings.center) params.center = settings.center;
  if (settings.patient_name !== undefined) params.patient_name = settings.patient_name === true || settings.patient_name === 'true' || settings.patient_name === '1' ? '1' : '0';
  if (settings.theme) params.theme = settings.theme;
  const { data } = await axios.get<{ widgets: ServerWidgetItem[] }>(`${notificationsApiBase()}/me/widget/gallery`, { ...sessionRequest(), params });
  return data.widgets ?? [];
}
