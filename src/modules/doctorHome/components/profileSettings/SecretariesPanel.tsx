import { SettingsDone, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import {
  CenterGrant,
  SecretaryAccess,
  activityKey,
  getSecretaries,
  getSecretaryActivity,
  inviteSecretary,
  normalizeCell,
  revokeSecretary,
  secretariesKey,
  secretaryErrorMessage,
  updateSecretary,
} from '@/modules/doctorPanel/secretary/api';
import { SecretaryScope } from '@/modules/doctorPanel/secretary/scopes';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, UserRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { formatDoctorCenterName } from '../../utils/centers';
import { formatMobile } from '../../utils/formatMobile';
import { LoadFailed, RowSwitch, RowsSkeleton, toFaDigits } from './chatSettingsUi';

const SCOPE_OPTIONS: { scope: SecretaryScope; title: string; subtitle: string }[] = [
  { scope: 'appointments', title: 'مراجعین من', subtitle: 'دیدن نوبت‌ها، ثبت و لغو نوبت، یادداشت' },
  { scope: 'schedule', title: 'ساعت کاری', subtitle: 'دیدن و تغییر ساعت کاری' },
  { scope: 'vacation', title: 'مرخصی', subtitle: 'ثبت و حذف مرخصی' },
];
const ALL_SCOPES = SCOPE_OPTIONS.map(option => option.scope);
const SCOPE_TITLE: Record<SecretaryScope, string> = { appointments: 'مراجعین', schedule: 'ساعت کاری', vacation: 'مرخصی' };

type Draft = Record<string, SecretaryScope[]>; // center id → scopes (a center missing here is closed)

interface CenterOption {
  id: string;
  name: string;
}

const toGrants = (draft: Draft) => Object.entries(draft).filter(([, scopes]) => scopes.length > 0).map(([id, scopes]) => ({ id, scopes }));

const fromAccess = (item: SecretaryAccess, centers: CenterOption[]): Draft =>
  item.center_scopes?.length
    ? Object.fromEntries(
        item.center_scopes.map((grant: CenterGrant) => [centers.find(center => center.id === grant.id)?.id ?? grant.id, grant.scopes]),
      )
    : Object.fromEntries(centers.map(center => [center.id, item.scopes]));

const describe = (item: SecretaryAccess, centers: CenterOption[]) => {
  const state = item.status === 'active' ? 'فعال' : 'منتظر ورود منشی';
  if (!item.center_scopes?.length) return `${state} · ${item.scopes.map(scope => SCOPE_TITLE[scope]).join('، ')}`;
  const names = item.center_scopes.map(grant => centers.find(center => center.id === grant.id)?.name ?? 'مرکز');
  return `${state} · ${toFaDigits(names.length)} مرکز: ${names.join('، ')}`;
};

/** which centers, and what in each: one block per center of the doctor */
const CenterGrantsEditor = ({ centers, draft, onChange }: { centers: CenterOption[]; draft: Draft; onChange: (next: Draft) => void }) => {
  const setCenter = (id: string, scopes: SecretaryScope[] | null) => {
    const next = { ...draft };
    if (scopes === null) delete next[id];
    else next[id] = scopes;
    onChange(next);
  };
  return (
    <>
      {centers.map(center => {
        const scopes = draft[center.id];
        const open = !!scopes;
        return (
          <SettingsSection key={center.id} title={center.name}>
            <SettingsRow
              icon={Building2}
              iconColor="bg-teal-500"
              title="دسترسی منشی به این مرکز"
              subtitle={open ? 'منشی این مرکز را می‌بیند' : 'منشی این مرکز را نمی‌بیند'}
              end={<RowSwitch label={`دسترسی به ${center.name}`} checked={open} onChange={on => setCenter(center.id, on ? [...ALL_SCOPES] : null)} />}
              onClick={() => setCenter(center.id, open ? null : [...ALL_SCOPES])}
            />
            {open &&
              SCOPE_OPTIONS.map(option => {
                const on = scopes.includes(option.scope);
                const toggle = () => setCenter(center.id, on ? scopes.filter(scope => scope !== option.scope) : [...scopes, option.scope]);
                return (
                  <SettingsRow
                    key={option.scope}
                    title={option.title}
                    subtitle={option.subtitle}
                    end={<RowSwitch label={`${option.title} در ${center.name}`} checked={on} onChange={toggle} />}
                    onClick={toggle}
                  />
                );
              })}
          </SettingsSection>
        );
      })}
    </>
  );
};

const timeText = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fa-IR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' });
};

/** what the secretaries did, as the doctor sees it */
const ActivityLog = ({ items, centers }: { items: SecretaryAccess[]; centers: CenterOption[] }) => {
  const log = useQuery(activityKey, () => getSecretaryActivity(50, 0), { retry: false, staleTime: 15_000 });
  if (log.isLoading) return <RowsSkeleton rows={2} />;
  if (log.isError) return <LoadFailed onRetry={() => log.refetch()} />;
  const rows = log.data ?? [];
  if (!items.length && !rows.length) return null;
  return (
    <SettingsSection title="فعالیت منشی‌ها" footer="هر تغییری که منشی می‌دهد و هر کاری که برایش مجاز نبوده، اینجا ثبت می‌شود.">
      {rows.length === 0 && <SettingsRow title="هنوز فعالیتی ثبت نشده" />}
      {rows.map((row, index) => {
        const who = row.secretary_cell;
        const center = row.center_id ? centers.find(candidate => candidate.id === row.center_id)?.name : undefined;
        return (
          <SettingsRow
            key={`${row.at}-${index}`}
            tone={row.allowed ? undefined : 'danger'}
            title={row.allowed ? row.label ?? 'درخواست' : `کار غیرمجاز: ${row.label ?? 'درخواست'}`}
            subtitle={[who ? formatMobile(who) : null, center, timeText(row.at)].filter(Boolean).join(' · ')}
          />
        );
      })}
    </SettingsSection>
  );
};

/**
 * Profile «منشی‌ها»: the doctor invites a secretary by mobile number, chooses which centers they may open and what they may
 * do in each. Money, tariffs and settings are never opened to them. Access can be changed or cut at any time, and everything
 * the secretary does is listed here.
 */
export const SecretariesPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const providerCenters = useUserInfoStore(state => state.info?.provider?.centers) as { id?: string; name?: unknown }[] | undefined;
  const centers = useMemo<CenterOption[]>(
    () => (providerCenters ?? []).filter(center => center.id).map(center => ({ id: String(center.id), name: formatDoctorCenterName(center) })),
    [providerCenters],
  );
  const list = useQuery(secretariesKey, getSecretaries, { retry: false, staleTime: 0 });
  const [cell, setCell] = useState('');
  const [touched, setTouched] = useState<Draft | null>(null);
  // until the doctor changes something, every center is open with every scope
  const draft: Draft = touched ?? Object.fromEntries(centers.map(center => [center.id, [...ALL_SCOPES]]));
  const setDraft = setTouched;
  const [selected, setSelected] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>({});

  const normalized = normalizeCell(cell);
  const refresh = () => {
    queryClient.invalidateQueries(secretariesKey);
    queryClient.invalidateQueries(activityKey);
  };
  const grants = toGrants(draft);

  const invite = useMutation(() => inviteSecretary({ cell: normalized as string, centers: grants }), {
    onSuccess: () => {
      setCell('');
      toast.success('دعوت ثبت شد. منشی با ورود به پذیرش۲۴ با همین شماره دسترسی می‌گیرد.');
      refresh();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'دعوت ثبت نشد. دوباره تلاش کنید.')),
  });
  const save = useMutation((id: string) => updateSecretary(id, toGrants(editDraft)), {
    onSuccess: () => {
      toast.success('دسترسی‌ها ذخیره شد.');
      setSelected(null);
      refresh();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'ذخیره نشد. دوباره تلاش کنید.')),
  });
  const revoke = useMutation((id: string) => revokeSecretary(id), {
    onSuccess: () => {
      setSelected(null);
      toast.success('دسترسی منشی قطع شد.');
      refresh();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'دسترسی قطع نشد. دوباره تلاش کنید.')),
  });

  const items = list.data ?? [];
  const picked = items.find(item => item.id === selected) ?? null;
  const open = (item: SecretaryAccess) => {
    if (item.id === selected) return setSelected(null);
    setEditDraft(fromAccess(item, centers));
    setSelected(item.id);
  };

  return (
    <>
      <SettingsDone label="دعوت" disabled={!normalized || grants.length === 0 || invite.isLoading} loading={invite.isLoading} onClick={() => invite.mutate()} />

      <SettingsSection
        title="دعوت منشی"
        footer="منشی با شمارهٔ خودش وارد پذیرش۲۴ می‌شود و فقط مرکزها و بخش‌هایی را می‌بیند که شما انتخاب می‌کنید. به امور مالی، تعرفه‌ها و تنظیمات پرداخت دسترسی ندارد."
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
      </SettingsSection>
      {centers.length === 0 && (
        <SettingsSection footer="مرکزهای شما هنوز بارگذاری نشده یا مرکزی ثبت نشده است؛ بدون مرکز نمی‌توان منشی دعوت کرد.">
          <SettingsRow title="مرکزی پیدا نشد" />
        </SettingsSection>
      )}
      <CenterGrantsEditor centers={centers} draft={draft} onChange={setDraft} />

      {list.isLoading && <RowsSkeleton rows={2} />}
      {list.isError && <LoadFailed onRetry={() => list.refetch()} />}
      {list.isSuccess && items.length > 0 && (
        <SettingsSection title="منشی‌های شما">
          {items.map(item => (
            <SettingsRow
              key={item.id}
              icon={UserRound}
              iconColor="bg-teal-500"
              title={<bdi dir="ltr">{formatMobile(item.secretary_cell)}</bdi>}
              subtitle={describe(item, centers)}
              onClick={() => open(item)}
            />
          ))}
        </SettingsSection>
      )}
      {picked && (
        <>
          <CenterGrantsEditor centers={centers} draft={editDraft} onChange={setEditDraft} />
          <SettingsSection>
            <SettingsRow
              title={save.isLoading ? 'در حال ذخیره…' : 'ذخیرهٔ دسترسی‌ها'}
              subtitle={toGrants(editDraft).length === 0 ? 'حداقل یک مرکز با یک دسترسی لازم است. برای قطع کامل از «قطع دسترسی» استفاده کنید.' : undefined}
              onClick={() => {
                if (save.isLoading) return;
                if (toGrants(editDraft).length === 0) return void toast.error('حداقل یک مرکز و یک دسترسی را روشن بگذارید.');
                save.mutate(picked.id);
              }}
            />
            <SettingsRow tone="danger" title={revoke.isLoading ? 'در حال قطع دسترسی…' : 'قطع دسترسی این منشی'} onClick={() => !revoke.isLoading && revoke.mutate(picked.id)} />
            <SettingsRow title="انصراف" onClick={() => setSelected(null)} />
          </SettingsSection>
        </>
      )}
      <ActivityLog items={items} centers={centers} />
    </>
  );
};

export default SecretariesPanel;
