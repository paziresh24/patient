import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text';
import AppBar from '@/common/components/layouts/appBar';
import { nativeAppCommandUrl } from '@/modules/doctorHome/utils/nativePush';
import { useRouter } from 'next/router';
import { useMemo, useState } from 'react';
import { useWidgetGallery } from '../useWidgetGallery';
import { WidgetKindItem, WidgetSize } from '../types';
import { Row, Segment, SettingRow, WALLPAPER, carry } from './controls';
import WidgetPreview, { WIDGET_BOX } from './widgetPreview';

export type WidgetDetailProps = {
  kind: WidgetKindItem;
  /** The launcher's widget id when opened for a widget just placed (or reconfigured): the button saves. */
  widgetId?: string;
  /** The size the launcher gave that widget; without it (opened inside the app) the user picks one. */
  size?: WidgetSize;
  query: Record<string, string | undefined>;
  /** Development only: local sample data instead of the service. */
  sample?: 'done' | 'next';
  onSave?: (kind: string, settings: Record<string, string | boolean>) => Promise<void>;
};

/** /_/widgets/<kind>/: a large preview on the wallpaper, redrawn as the settings change; save / add at the bottom. */
export const WidgetDetail = ({ kind, widgetId, size: givenSize, query, sample, onSave }: WidgetDetailProps) => {
  const router = useRouter();
  const [size, setSize] = useState<WidgetSize>(givenSize ?? 'medium');
  // Saved settings come back in the query (the app adds them when it reopens this widget's page).
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(
      kind.settings.map(s => {
        const saved = query[s.id];
        if (saved === undefined) return [s.id, s.value];
        if (s.type === 'switch') return [s.id, saved === 'true' || saved === '1'];
        return [s.id, s.options.some(o => o.id === saved) ? saved : s.value];
      }),
    ),
  );
  const [saving, setSaving] = useState(false);
  const prefersDark = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches, []);
  // Every change asks the service again: the preview is drawn there with these settings (the last one stays meanwhile).
  const live = useWidgetGallery(
    { center: values.center as string | undefined, patient_name: values.patient_name as boolean | undefined, theme: values.theme as string | undefined },
    sample,
  );
  const preview = live.data?.find(k => k.id === kind.id)?.preview ?? kind.preview;
  const theme = values.theme === 'dark' || (values.theme === 'auto' && prefersDark) ? 'dark' : 'light';
  const box = WIDGET_BOX[size];
  // Fit a 300dp widget in a 360px screen with room for the wallpaper around it.
  const scale = Math.min(1, 280 / box.width);

  const save = async () => {
    setSaving(true);
    try {
      await onSave?.(kind.id, values);
      // From a placed widget: that widget shows this kind with these settings; from inside the app: ask to pin it.
      window.location.href = widgetId
        ? nativeAppCommandUrl('widget-set', { id: widgetId, kind: kind.id, ...values })
        : nativeAppCommandUrl('widget', { kind: kind.id });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-white pb-28">
      <AppBar
        title={kind.title}
        backButton
        onBackClick={() => (window.history.length > 1 ? router.back() : router.replace(`/_/widgets/${carry(query)}`))}
        notification={false}
        largeTitle
        className="!shadow-none"
      />
      <div className={`flex items-center justify-center ${WALLPAPER}`} style={{ height: 300 * scale + 64 }}>
        <div style={{ width: box.width * scale, height: box.height * scale }}>
          <div className="origin-top-right" style={{ transform: `scale(${scale})` }}>
            <WidgetPreview spec={preview} size={size} theme={theme} />
          </div>
        </div>
      </div>
      <div className="px-4 pt-2">
        {kind.about && <Text as="p" fontSize="sm" className="py-3 leading-6 text-slate-600">{kind.about}</Text>}
        {!widgetId && !givenSize && (
          <Row title="اندازه">
            <Segment
              options={(['small', 'medium', 'large'] as WidgetSize[]).map(s => ({ id: s, title: WIDGET_BOX[s].label }))}
              value={size}
              onChange={s => setSize(s as WidgetSize)}
            />
          </Row>
        )}
        {kind.settings.map(s => (
          <SettingRow key={s.id} setting={s} value={values[s.id]} onChange={v => setValues(prev => ({ ...prev, [s.id]: v }))} />
        ))}
      </div>
      <div className="fixed inset-x-0 bottom-0 border-t border-slate-100 bg-white p-4">
        <Button block loading={saving} onClick={save}>
          {widgetId ? 'ذخیره' : 'افزودن به صفحهٔ خانه'}
        </Button>
      </div>
    </div>
  );
};

export default WidgetDetail;
