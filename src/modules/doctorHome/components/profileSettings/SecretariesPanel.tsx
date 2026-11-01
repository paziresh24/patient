import { Latin, SettingsDone, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { SecretaryAccess, getSecretaries, inviteSecretary, normalizeCell, revokeSecretary, secretariesKey, secretaryErrorMessage } from '@/modules/doctorPanel/secretary/api';
import { SecretaryScope } from '@/modules/doctorPanel/secretary/scopes';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserRound } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { formatMobile } from '../../utils/formatMobile';
import { LoadFailed, RowSwitch, RowsSkeleton } from './chatSettingsUi';

const SCOPE_OPTIONS: { scope: SecretaryScope; title: string; subtitle: string }[] = [
  { scope: 'appointments', title: 'مراجعین من', subtitle: 'دیدن نوبت‌ها، ثبت و لغو نوبت، یادداشت' },
  { scope: 'schedule', title: 'ساعت کاری', subtitle: 'دیدن و تغییر ساعت کاری مطب' },
  { scope: 'vacation', title: 'مرخصی', subtitle: 'ثبت و حذف مرخصی' },
];
const SCOPE_TITLE: Record<SecretaryScope, string> = { appointments: 'مراجعین', schedule: 'ساعت کاری', vacation: 'مرخصی' };

const describe = (item: SecretaryAccess) =>
  `${item.status === 'active' ? 'فعال' : 'منتظر ورود منشی'} · ${item.scopes.map(scope => SCOPE_TITLE[scope]).join('، ')}`;

/**
 * Profile «منشی‌ها»: the doctor invites a secretary by mobile number and chooses what they may open. The secretary signs in
 * with their own number (no shared password); money, tariffs and settings are never opened to them. Access can be cut at any time.
 */
export const SecretariesPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const list = useQuery(secretariesKey, getSecretaries, { retry: false, staleTime: 0 });
  const [cell, setCell] = useState('');
  const [scopes, setScopes] = useState<SecretaryScope[]>(SCOPE_OPTIONS.map(option => option.scope));
  const [selected, setSelected] = useState<string | null>(null);

  const normalized = normalizeCell(cell);
  const refresh = () => queryClient.invalidateQueries(secretariesKey);

  const invite = useMutation(() => inviteSecretary({ cell: normalized as string, scopes }), {
    onSuccess: () => {
      setCell('');
      toast.success('دعوت ثبت شد. منشی با ورود به پذیرش۲۴ با همین شماره دسترسی می‌گیرد.');
      refresh();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'دعوت ثبت نشد. دوباره تلاش کنید.')),
  });
  const revoke = useMutation((id: string) => revokeSecretary(id), {
    onSuccess: () => {
      setSelected(null);
      toast.success('دسترسی منشی قطع شد.');
      refresh();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'دسترسی قطع نشد. دوباره تلاش کنید.')),
  });

  const toggle = (scope: SecretaryScope, on: boolean) => setScopes(current => (on ? [...current, scope] : current.filter(item => item !== scope)));
  const items = list.data ?? [];
  const picked = items.find(item => item.id === selected) ?? null;

  return (
    <>
      <SettingsDone label="دعوت" disabled={!normalized || scopes.length === 0 || invite.isLoading} loading={invite.isLoading} onClick={() => invite.mutate()} />

      <SettingsSection
        title="دعوت منشی"
        footer="منشی با شمارهٔ خودش وارد پذیرش۲۴ می‌شود و فقط بخش‌های انتخاب‌شده را می‌بیند. به امور مالی، تعرفه‌ها و تنظیمات پرداخت دسترسی ندارد. هر زمان بخواهید دسترسی را قطع کنید."
      >
        <SettingsInput
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          placeholder="شمارهٔ موبایل منشی (۰۹…)"
          value={cell}
          error={cell !== '' && !normalized}
          onValueChange={setCell}
          maxLength={14}
        />
        {SCOPE_OPTIONS.map(option => (
          <SettingsRow
            key={option.scope}
            title={option.title}
            subtitle={option.subtitle}
            end={<RowSwitch label={option.title} checked={scopes.includes(option.scope)} onChange={on => toggle(option.scope, on)} />}
            onClick={() => toggle(option.scope, !scopes.includes(option.scope))}
          />
        ))}
      </SettingsSection>

      {list.isLoading && <RowsSkeleton rows={2} />}
      {list.isError && <LoadFailed onRetry={() => list.refetch()} />}
      {list.isSuccess && items.length > 0 && (
        <SettingsSection title="منشی‌های شما">
          {items.map(item => (
            <SettingsRow
              key={item.id}
              icon={UserRound}
              iconColor="bg-teal-500"
              title={<Latin>{formatMobile(item.secretary_cell)}</Latin>}
              subtitle={describe(item)}
              onClick={() => setSelected(item.id === selected ? null : item.id)}
            />
          ))}
        </SettingsSection>
      )}
      {picked && (
        <SettingsSection>
          <SettingsRow tone="danger" title={revoke.isLoading ? 'در حال قطع دسترسی…' : 'قطع دسترسی این منشی'} onClick={() => !revoke.isLoading && revoke.mutate(picked.id)} />
          <SettingsRow title="انصراف" onClick={() => setSelected(null)} />
        </SettingsSection>
      )}
    </>
  );
};

export default SecretariesPanel;
