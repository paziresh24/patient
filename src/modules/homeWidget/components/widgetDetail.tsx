import AppBar from '@/common/components/layouts/appBar';
import {
  SETTINGS_PAGE_BG,
  SettingsActionBar,
  SettingsButton,
  SettingsRadio,
  SettingsRow,
  SettingsSection,
} from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { RowSwitch } from '@/modules/doctorHome/components/profileSettings/chatSettingsUi';
import { nativeAppCommandUrl } from '@/modules/doctorHome/utils/nativePush';
import { Building2, UserRound } from 'lucide-react';
import { useRouter } from 'next/router';
import { useMemo, useState } from 'react';
import ActionsOrder from './actionsOrder';
import { useCanPinWidget } from '../useCanPinWidget';
import { rememberPin } from '../pendingPin';
import { useWidgetGallery } from '../useWidgetGallery';
import { WidgetKindItem, WidgetSetting, WidgetSize } from '../types';
import { carry } from './controls';
import SizeCarousel, { SIZE_ORDER } from './sizeCarousel';
import CenterSheet from './centerSheet';
import WidgetPreview from './widgetPreview';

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

/**
 * /_/widgets/<kind>/ (the iOS widget gallery's add screen): name and one line, the widget large, its sizes by swiping,
 * redrawn as the settings change; save / add at the bottom.
 */
export const WidgetDetail = ({ kind, widgetId, size: givenSize, query, sample, onSave }: WidgetDetailProps) => {
  const router = useRouter();
  const [size, setSize] = useState<WidgetSize>(givenSize ?? (kind.sizes?.length && !kind.sizes.includes('medium') ? kind.sizes[0] : 'medium'));
  // Saved settings come back in the query (the app adds them when it reopens this widget's page).
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(
      kind.settings.map(s => {
        const saved = query[s.id];
        if (s.type === 'order') {
          // kept as «a,b,c» (the app sends it back in the query the same way)
          const picked = (saved ?? '').split(',').filter(id => s.options.some(o => o.id === id));
          return [s.id, (picked.length ? picked : s.value).join(',')];
        }
        if (saved === undefined) return [s.id, s.value];
        if (s.type === 'switch') return [s.id, saved === 'true' || saved === '1'];
        return [s.id, s.options.some(o => o.id === saved) ? saved : s.value];
      }),
    ),
  );
  const [saving, setSaving] = useState(false);
  // outside the app a p24push link would only open Google Play: there the button sends to the app instead
  const canPin = useCanPinWidget(widgetId);
  const prefersDark = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches, []);
  // Every change asks the service again: the preview is drawn there with these settings (the last one stays meanwhile).
  const live = useWidgetGallery(
    {
      center: values.center as string | undefined,
      patient_name: values.patient_name as boolean | undefined,
      theme: values.theme as string | undefined,
      actions: values.actions as string | undefined,
    },
    sample,
  );
  const preview = live.data?.find(k => k.id === kind.id)?.preview ?? kind.preview;
  const theme = values.theme === 'dark' || (values.theme === 'auto' && prefersDark) ? 'dark' : 'light';
  // Opened for a placed widget (or with its size): that size only; inside the app every size this kind is meant for.
  const pickable: WidgetSize[] = widgetId || givenSize ? [size] : SIZE_ORDER.filter(sz => !kind.sizes?.length || kind.sizes.includes(sz));

  const save = async () => {
    setSaving(true);
    try {
      await onSave?.(kind.id, values);
      // From a placed widget: that widget shows this kind with these settings. From inside the app: ask the launcher to
      // add one, with the kind, size and settings chosen here (newer apps apply them when it lands; for older ones the
      // page they reopen applies them, see pendingPin).
      if (widgetId) {
        window.location.href = nativeAppCommandUrl('widget-set', { id: widgetId, kind: kind.id, ...values });
      } else {
        rememberPin(kind.id, values);
        window.location.href = nativeAppCommandUrl('widget', { kind: kind.id, size, ...values });
      }
    } finally {
      setSaving(false);
    }
  };

  const [sheet, setSheet] = useState<string | null>(null);
  const set = (id: string, v: string | boolean) => setValues(prev => ({ ...prev, [id]: v }));
  const choices = kind.settings.filter(st => st.type !== 'switch' && st.type !== 'order' && st.id !== 'center');
  const orders = kind.settings.filter((st): st is Extract<WidgetSetting, { type: 'order' }> => st.type === 'order');
  const rows = kind.settings.filter(st => st.type === 'switch' || st.id === 'center');
  const optionTitle = (st: WidgetSetting) =>
    st.type === 'switch' || st.type === 'order' ? undefined : st.options.find(o => o.id === values[st.id])?.title ?? '';

  return (
    <div dir="rtl" className={classNames('flex min-h-screen flex-col', SETTINGS_PAGE_BG)}>
      <AppBar
        title=""
        backButton
        onBackClick={() => (window.history.length > 1 ? router.back() : router.replace(`/_/widgets/${carry(query)}`))}
        notification={false}
        largeTitle
        className="shrink-0 !bg-[#F2F2F2] !shadow-none"
      />
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-3 pb-2 pt-1">
        <header className="flex flex-col items-center px-6 text-center">
          <h1 className="text-[22px] font-bold leading-8 text-[#1c1c1e]">{kind.title}</h1>
          {(kind.about || kind.description) && (
            <p className="mt-1 text-[14px] leading-6 text-[#6c6c70]">{kind.about || kind.description}</p>
          )}
        </header>

        <SizeCarousel sizes={pickable} size={size} onSize={setSize}>
          {sz => <WidgetPreview spec={preview} size={sz} theme={theme} />}
        </SizeCarousel>

        {rows.length > 0 && (
          <SettingsSection title="نمایش">
            {rows.map(st =>
              st.type === 'switch' ? (
                <SettingsRow
                  key={st.id}
                  icon={UserRound}
                  title={st.title}
                  subtitle={st.hint}
                  onClick={() => set(st.id, !values[st.id])}
                  end={<RowSwitch checked={Boolean(values[st.id])} label={st.title} onChange={on => set(st.id, on)} />}
                />
              ) : (
                <SettingsRow key={st.id} icon={Building2} title={st.title} value={optionTitle(st)} onClick={() => setSheet(st.id)} />
              ),
            )}
          </SettingsSection>
        )}

        {orders.map(st => (
          <ActionsOrder
            key={st.id}
            options={st.options}
            max={st.max}
            value={String(values[st.id] ?? '').split(',').filter(Boolean)}
            onChange={ids => set(st.id, ids.join(','))}
          />
        ))}

        {choices.map(st =>
          st.type === 'switch' ? null : (
            <SettingsSection key={st.id} title={st.title}>
              {st.options.map(o => (
                <SettingsRow key={o.id} title={o.title} onClick={() => set(st.id, o.id)} end={<SettingsRadio checked={values[st.id] === o.id} />} />
              ))}
            </SettingsSection>
          ),
        )}

        <SettingsActionBar>
          {canPin ? (
            <SettingsButton loading={saving} onClick={save}>
              {widgetId ? 'ذخیره' : 'افزودن به صفحهٔ اصلی'}
            </SettingsButton>
          ) : (
            <>
              <p className="px-4 pb-3 text-center text-[12.5px] leading-5 text-[#767c86]">
                این ویجت را از داخل اپ اندروید پذیرش۲۴ به صفحهٔ اصلی گوشی اضافه کنید.
              </p>
              <SettingsButton onClick={() => window.location.assign('https://www.paziresh24.com/app')}>دریافت اپ</SettingsButton>
            </>
          )}
        </SettingsActionBar>
      </div>

      {kind.settings.map(st =>
        st.type === 'select' && st.id === 'center' ? (
          <CenterSheet
            key={st.id}
            open={sheet === st.id}
            onOpenChange={open => setSheet(open ? st.id : null)}
            title={st.title}
            options={st.options}
            value={String(values[st.id])}
            onChange={id => set(st.id, id)}
          />
        ) : null,
      )}
    </div>
  );
};

export default WidgetDetail;
