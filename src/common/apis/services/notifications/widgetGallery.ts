import axios from 'axios';
import { notificationsApiBase, sessionRequest } from './inbox';

/** One setting as the notifications service describes it (src/widgetSettings.ts there). */
export type ServerWidgetSetting = {
  key: string;
  /** order: an ordered pick of up to `max` options (the quick-actions widget's shortcuts) */
  type: 'select' | 'switch' | 'order';
  title: string;
  description?: string;
  options?: { value: string; label: string; description?: string; icon?: string }[];
  default: string | boolean | string[];
  max?: number;
};

export type ServerWidgetItem = {
  id: string;
  title: string;
  description?: string;
  preview: unknown;
  settings: ServerWidgetSetting[];
  /** the sizes this kind is meant for */
  sizes?: string[];
  /** where it sits on the widget page (spec.catalog on the server, else its audience) */
  section?: { id: string; title: string };
  order?: number;
};

/** size: the placed widget's size (the app opens the catalog with it); only the kinds meant for it come back. */
export type WidgetGallerySettings = { center?: string; patient_name?: boolean | string; theme?: string; actions?: string; size?: string };

/**
 * The widget page's catalog, previews drawn with the user's own data and these settings.
 * With the user's login (/me/widget/gallery), or — when the app opened the page with its phone's token (test builds
 * open a dev origin, where the site has no login) — as that phone (/devices/widget/gallery).
 */
export async function getWidgetGallery(settings: WidgetGallerySettings = {}, deviceToken?: string | null): Promise<ServerWidgetItem[]> {
  // ui=2: this page draws the widgets' new design (the same one the app draws), see homeWidget/widgetPreview
  const params: Record<string, string> = { ui: '2' };
  if (settings.center) params.center = settings.center;
  if (settings.patient_name !== undefined) params.patient_name = settings.patient_name === true || settings.patient_name === 'true' || settings.patient_name === '1' ? '1' : '0';
  if (settings.theme) params.theme = settings.theme;
  if (settings.actions) params.actions = settings.actions;
  if (settings.size && /^(small|medium|large|wide|square)$/.test(settings.size)) params.size = settings.size;
  const { data } = deviceToken
    ? await axios.get<{ widgets: ServerWidgetItem[] }>(`${notificationsApiBase()}/devices/widget/gallery`, {
        headers: { Authorization: `Bearer ${deviceToken}` },
        params,
      })
    : await axios.get<{ widgets: ServerWidgetItem[] }>(`${notificationsApiBase()}/me/widget/gallery`, { ...sessionRequest(), params });
  return data.widgets ?? [];
}
