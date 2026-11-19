import Button from '@/common/components/atom/button';
import Switch from '@/common/components/atom/switch';
import Text from '@/common/components/atom/text';
import classNames from '@/common/utils/classNames';
import { nativeAppCommandUrl } from '@/modules/doctorHome/utils/nativePush';
import { useMemo, useState } from 'react';
import { WidgetKindItem, WidgetSetting, WidgetSize } from '../types';
import WidgetPreview, { WIDGET_BOX } from './widgetPreview';

type Values = Record<string, Record<string, string | boolean>>;

const Segment = ({ options, value, onChange }: { options: { id: string; title: string }[]; value: string; onChange: (id: string) => void }) => (
  <div className="flex rounded-xl bg-slate-100 p-1">
    {options.map(o => (
      <button
        key={o.id}
        type="button"
        onClick={() => onChange(o.id)}
        className={classNames('press rounded-lg px-3 py-1.5 text-sm', o.id === value ? 'bg-white font-semibold text-slate-800 shadow-sm' : 'text-slate-500')}
      >
        {o.title}
      </button>
    ))}
  </div>
);

const SettingRow = ({ setting, value, onChange }: { setting: WidgetSetting; value: string | boolean; onChange: (v: string | boolean) => void }) => (
  <div className="flex min-h-[3.5rem] items-center justify-between gap-3 border-t border-slate-100 py-2">
    <div className="flex flex-col">
      <Text fontSize="sm" fontWeight="medium">{setting.title}</Text>
      {'hint' in setting && setting.hint && <Text fontSize="xs" className="text-slate-500">{setting.hint}</Text>}
    </div>
    {setting.type === 'switch' && <Switch checked={Boolean(value)} onChange={e => onChange(e.target.checked)} />}
    {setting.type === 'segment' && <Segment options={setting.options} value={String(value)} onChange={onChange} />}
    {setting.type === 'select' && (
      <select
        value={String(value)}
        onChange={e => onChange(e.target.value)}
        className="rounded-lg bg-transparent py-1 text-sm font-medium text-primary outline-none"
      >
        {setting.options.map(o => <option key={o.id} value={o.id}>{o.title}</option>)}
      </select>
    )}
  </div>
);

export type WidgetGalleryProps = {
  kinds: WidgetKindItem[];
  /** The launcher's widget id when the page was opened for a widget just placed (or reconfigured). */
  widgetId?: string;
  /** The size the launcher gave that widget; without a widget id the user picks it. */
  size?: WidgetSize;
  initialKind?: string;
  onSave?: (kind: string, settings: Record<string, string | boolean>) => Promise<void>;
};

/**
 * «ب»: every widget kind as a card with its live preview; the chosen card opens its settings. From a placed widget
 * (widgetId) the button saves and hands the choice back to the app; from inside the app it asks the launcher to add it.
 */
export const WidgetGallery = ({ kinds, widgetId, size: givenSize, initialKind, onSave }: WidgetGalleryProps) => {
  const [selected, setSelected] = useState(initialKind && kinds.some(k => k.id === initialKind) ? initialKind : kinds[0]?.id);
  const [size, setSize] = useState<WidgetSize>(givenSize ?? 'medium');
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(kinds.map(k => [k.id, Object.fromEntries(k.settings.map(s => [s.id, s.value]))])),
  );
  const prefersDark = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches, []);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await onSave?.(selected, values[selected]);
      const query = new URLSearchParams({ kind: selected });
      if (widgetId) query.set('id', widgetId);
      window.location.href = nativeAppCommandUrl(widgetId ? 'widget-set' : 'widget', query.toString());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 pb-28">
      <div className="sticky top-0 z-10 border-b border-slate-100 bg-white px-4 py-4">
        <Text as="h1" fontSize="lg" fontWeight="bold">ویجت‌های پذیرش۲۴</Text>
      </div>
      <div className="flex flex-col gap-3 p-4">
        {kinds.map(kind => {
          const active = kind.id === selected;
          const v = values[kind.id] ?? {};
          const theme = v.theme === 'dark' || (v.theme === 'auto' && prefersDark) ? 'dark' : 'light';
          return (
            <section
              key={kind.id}
              data-kind={kind.id}
              className={classNames('overflow-hidden rounded-2xl border bg-white', active ? 'border-primary ring-1 ring-primary' : 'border-slate-200')}
            >
              <button
                type="button"
                onClick={() => setSelected(kind.id)}
                className="flex w-full items-center justify-center bg-gradient-to-br from-[#d9c7a3] via-[#c2a35f] to-[#4a5a92] py-5"
                aria-label={kind.title}
              >
                <div className="origin-center" style={{ transform: WIDGET_BOX[active ? size : 'medium'].height > 200 ? 'scale(0.8)' : undefined }}>
                  <WidgetPreview spec={kind.preview} size={active ? size : 'medium'} theme={theme} />
                </div>
              </button>
              <div className="px-4 pb-2 pt-3">
                <div className="flex items-center justify-between gap-3 pb-2">
                  <div className="flex flex-col">
                    <Text fontWeight="bold">{kind.title}</Text>
                    {kind.description && <Text fontSize="sm" className="text-slate-500">{kind.description}</Text>}
                  </div>
                  <Button size="sm" variant={active ? 'primary' : 'secondary'} onClick={() => setSelected(kind.id)}>
                    {active ? 'انتخاب شد' : 'انتخاب'}
                  </Button>
                </div>
                {active && (
                  <>
                    {!widgetId && !givenSize && (
                      <div className="flex min-h-[3.5rem] items-center justify-between gap-3 border-t border-slate-100 py-2">
                        <Text fontSize="sm" fontWeight="medium">اندازه</Text>
                        <Segment
                          options={(['small', 'medium', 'large'] as WidgetSize[]).map(s => ({ id: s, title: WIDGET_BOX[s].label }))}
                          value={size}
                          onChange={s => setSize(s as WidgetSize)}
                        />
                      </div>
                    )}
                    {kind.settings.map(s => (
                      <SettingRow
                        key={s.id}
                        setting={s}
                        value={v[s.id]}
                        onChange={val => setValues(prev => ({ ...prev, [kind.id]: { ...prev[kind.id], [s.id]: val } }))}
                      />
                    ))}
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <div className="fixed inset-x-0 bottom-0 border-t border-slate-100 bg-white p-4">
        <Button block loading={saving} onClick={save}>
          {widgetId ? 'ذخیره' : 'افزودن به صفحهٔ خانه'}
        </Button>
      </div>
    </div>
  );
};

export default WidgetGallery;
