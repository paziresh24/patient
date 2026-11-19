import Switch from '@/common/components/atom/switch';
import Text from '@/common/components/atom/text';
import classNames from '@/common/utils/classNames';
import { WidgetSetting } from '../types';

export const Segment = ({ options, value, onChange }: { options: { id: string; title: string }[]; value: string; onChange: (id: string) => void }) => (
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

export const Row = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <div className="flex min-h-[3.5rem] items-center justify-between gap-3 border-t border-slate-100 py-2 first:border-t-0">
    <div className="flex flex-col">
      <Text fontSize="sm" fontWeight="medium">{title}</Text>
      {hint && <Text fontSize="xs" className="text-slate-500">{hint}</Text>}
    </div>
    {children}
  </div>
);

export const SettingRow = ({ setting, value, onChange }: { setting: WidgetSetting; value: string | boolean; onChange: (v: string | boolean) => void }) => (
  <Row title={setting.title} hint={'hint' in setting ? setting.hint : undefined}>
    {setting.type === 'switch' && <Switch checked={Boolean(value)} onChange={e => onChange(e.target.checked)} />}
    {setting.type === 'segment' && <Segment options={setting.options} value={String(value)} onChange={onChange} />}
    {setting.type === 'select' && (
      <select value={String(value)} onChange={e => onChange(e.target.value)} className="rounded-lg bg-transparent py-1 text-sm font-medium text-primary outline-none">
        {setting.options.map(o => <option key={o.id} value={o.id}>{o.title}</option>)}
      </select>
    )}
  </Row>
);

/** The home-screen look behind a preview (a wallpaper, not a flat card). */
export const WALLPAPER = 'bg-gradient-to-br from-[#d9c7a3] via-[#c2a35f] to-[#4a5a92]';

/** id / size / sample travel between the catalog and a widget's page. */
export const carry = (query: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  for (const k of ['id', 'size', 'sample']) if (query[k]) q.set(k, query[k] as string);
  const s = q.toString();
  return s ? `?${s}` : '';
};
