import { getWidgetGallery, ServerWidgetItem, WidgetGallerySettings } from '@/common/apis/services/notifications/widgetGallery';
import { useQuery } from '@tanstack/react-query';
import { widgetDeviceToken } from './deviceToken';
import { sampleKinds } from './sample';
import { WidgetKindItem, WidgetSetting, WidgetSize, WidgetSpec } from './types';

/** The service's setting → this page's control: the theme is a segment, other selects a dropdown. */
const toSetting = (s: ServerWidgetItem['settings'][number]): WidgetSetting => {
  if (s.type === 'order') {
    const options = (s.options ?? []).map(o => ({ id: o.value, title: o.label, icon: o.icon }));
    return { id: s.key, type: 'order', title: s.title, options, value: Array.isArray(s.default) ? s.default : [], max: s.max ?? 4 };
  }
  if (s.type === 'switch') return { id: s.key, type: 'switch', title: s.title, hint: s.description, value: s.default === true || s.default === 'true' };
  const options = (s.options ?? []).map(o => ({ id: o.value, title: o.label, description: o.description || undefined }));
  const value = String(s.default ?? options[0]?.id ?? '');
  if (s.key === 'theme') return { id: s.key, type: 'segment', title: s.title, options, value };
  return { id: s.key, type: 'select', title: s.title, hint: s.description, options, value };
};

export const toKindItem = (w: ServerWidgetItem): WidgetKindItem => ({
  id: w.id,
  title: w.title,
  description: w.description,
  preview: w.preview as WidgetSpec,
  settings: (w.settings ?? []).map(toSetting),
  section: w.section?.id && w.section.title ? w.section : { id: 'general', title: 'همه' },
  order: Number.isFinite(w.order) ? Number(w.order) : 100,
  sizes: w.sizes?.filter((s): s is WidgetSize => /^(small|medium|large|wide|square)$/.test(s)),
});

const ROLE_SECTIONS = ['doctor', 'patient'];
/**
 * One section per role, nothing shared: a kind the server still puts in a shared section ("general", or none) joins
 * the viewer's own role section, and the kinds inside a section run by their order (most used on top).
 */
export const oneSectionPerRole = (kinds: WidgetKindItem[]): WidgetKindItem[] => {
  const role = kinds.find(k => ROLE_SECTIONS.includes(k.section.id))?.section;
  const placed = role ? kinds.map(k => (ROLE_SECTIONS.includes(k.section.id) ? k : { ...k, section: role })) : kinds;
  const rank = (id: string) => (id === role?.id ? 0 : 1);
  return placed
    .map((k, i) => ({ k, i }))
    .sort((a, b) => rank(a.k.section.id) - rank(b.k.section.id) || a.k.order - b.k.order || a.i - b.i)
    .map(x => x.k);
};

/**
 * The widget kinds with previews from the notifications service (user's own data, these settings).
 * `sample` (development only) draws the page from local sample data instead.
 */
export const useWidgetGallery = (settings: WidgetGallerySettings, sample?: 'done' | 'next', enabled = true) => {
  const useSample = !!sample && process.env.NODE_ENV !== 'production';
  return useQuery<WidgetKindItem[]>({
    queryKey: ['widget-gallery', useSample ? sample : null, settings.center ?? '', String(settings.patient_name ?? ''), settings.theme ?? '', settings.actions ?? '', settings.size ?? ''],
    queryFn: async () => (useSample ? sampleKinds(sample) : oneSectionPerRole((await getWidgetGallery(settings, widgetDeviceToken())).map(toKindItem))),
    keepPreviousData: true,
    staleTime: 30_000,
    retry: 1,
    enabled,
  });
};
