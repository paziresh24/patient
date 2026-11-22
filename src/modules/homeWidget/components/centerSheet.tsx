import { SETTINGS_PAGE_BG, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import { Check } from 'lucide-react';

type Option = { id: string; title: string; description?: string };

/**
 * Which center the widget shows, in the site's bottom sheet: the name, its address under it (none for online
 * visits or a center without one), a check on the chosen one; «همهٔ مراکز» stays first.
 */
export const CenterSheet = ({
  open,
  onOpenChange,
  title,
  options,
  value,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  options: Option[];
  value: string;
  onChange: (id: string) => void;
}) => {
  const all = options.filter(o => o.id === 'all');
  const centers = options.filter(o => o.id !== 'all');
  return (
    <DsDrawer open={open} onOpenChange={onOpenChange} title={title} description="نوبت‌های کدام مرکز در ویجت دیده شود">
      <div className={classNames('flex max-h-[70vh] flex-col gap-3 overflow-y-auto px-3 pb-4 pt-3', SETTINGS_PAGE_BG)}>
        {[all, centers].filter(group => group.length).map((group, i) => (
          <SettingsSection key={i} title={i === 1 && all.length ? 'مراکز شما' : undefined}>
            {group.map(o => (
              <SettingsRow
                key={o.id}
                title={o.title}
                subtitle={o.description}
                end={
                  o.id === value ? (
                    <Check size={22} strokeWidth={2.4} className="shrink-0 text-primary" aria-label="انتخاب‌شده" />
                  ) : undefined
                }
                onClick={() => {
                  onChange(o.id);
                  onOpenChange(false);
                }}
              />
            ))}
          </SettingsSection>
        ))}
      </div>
    </DsDrawer>
  );
};

export default CenterSheet;
