import { SETTINGS_PAGE_BG, SettingsButton, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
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
import { ChevronDown, Plus, UserRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { formatDoctorCenterName } from '../../utils/centers';
import { formatMobile } from '../../utils/formatMobile';
import { DsDrawer } from '../DsDrawer';
import { LoadFailed, RowSwitch, RowsSkeleton, toFaDigits } from './chatSettingsUi';

const SCOPE_OPTIONS: { scope: SecretaryScope; title: string; subtitle: string }[] = [
  { scope: 'appointments', title: 'مراجعین', subtitle: 'دیدن نوبت‌ها، ثبت و لغو نوبت، یادداشت' },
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
const allOpen = (centers: CenterOption[]): Draft => Object.fromEntries(centers.map(center => [center.id, [...ALL_SCOPES]]));

const fromAccess = (item: SecretaryAccess, centers: CenterOption[]): Draft =>
  item.center_scopes?.length
    ? Object.fromEntries(item.center_scopes.map((grant: CenterGrant) => [grant.id, grant.scopes]))
    : Object.fromEntries(centers.map(center => [center.id, item.scopes]));

/** «همهٔ دسترسی‌ها» / «مراجعین و مرخصی» — what a center grants, in one short phrase */
const scopesText = (scopes: SecretaryScope[]) =>
  scopes.length === ALL_SCOPES.length ? 'همهٔ دسترسی‌ها' : scopes.length ? scopes.map(scope => SCOPE_TITLE[scope]).join(' و ') : 'بدون دسترسی';

const summary = (item: SecretaryAccess, centers: CenterOption[]) => {
  const state = item.status === 'active' ? 'فعال' : 'منتظر ورود منشی';
  const grants = item.center_scopes?.length ? item.center_scopes : centers.map(center => ({ id: center.id, scopes: item.scopes }));
  if (centers.length <= 1) return `${state} · ${scopesText(grants[0]?.scopes ?? item.scopes)}`;
  return `${state} · ${toFaDigits(grants.length)} از ${toFaDigits(centers.length)} مرکز`;
};

/** Scope switches for one center. */
const ScopeRows = ({ name, scopes, onChange }: { name: string; scopes: SecretaryScope[]; onChange: (next: SecretaryScope[]) => void }) => (
  <>
    {SCOPE_OPTIONS.map(option => {
      const on = scopes.includes(option.scope);
      const toggle = () => onChange(on ? scopes.filter(scope => scope !== option.scope) : [...scopes, option.scope]);
      return (
        <SettingsRow
          key={option.scope}
          title={option.title}
          subtitle={option.subtitle}
          end={<RowSwitch label={`${option.title} در ${name}`} checked={on} onChange={toggle} />}
          onClick={toggle}
        />
      );
    })}
  </>
);

/**
 * What the secretary may do. One center (most doctors): just the three switches. Several centers: one row per center that opens
 * (accordion) to its own switches, with a one-line summary, so the sheet stays short instead of repeating every switch for every center.
 */
const GrantsEditor = ({ centers, draft, onChange }: { centers: CenterOption[]; draft: Draft; onChange: (next: Draft) => void }) => {
  const [expanded, setExpanded] = useState<string | null>(null);
  const set = (id: string, scopes: SecretaryScope[] | null) => {
    const next = { ...draft };
    if (scopes === null) delete next[id];
    else next[id] = scopes;
    onChange(next);
  };
  if (centers.length === 1) {
    const only = centers[0];
    return (
      <SettingsSection title="چه کارهایی را می‌تواند انجام دهد؟">
        <ScopeRows name={only.name} scopes={draft[only.id] ?? []} onChange={scopes => set(only.id, scopes)} />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection title="به کدام مرکزها و چه کارهایی؟" footer="مرکزی که خاموش باشد برای منشی دیده نمی‌شود.">
      {centers.map(center => {
        const scopes = draft[center.id];
        const open = !!scopes;
        const isExpanded = open && expanded === center.id;
        return (
          <div key={center.id}>
            <SettingsRow
              title={center.name}
              subtitle={open ? scopesText(scopes) : 'بدون دسترسی'}
              end={
                <span className="flex items-center gap-2">
                  {open && <ChevronDown aria-hidden className={classNames('h-4 w-4 text-[#9a9a9a] transition-transform', isExpanded && 'rotate-180')} />}
                  <RowSwitch label={`دسترسی به ${center.name}`} checked={open} onChange={on => (set(center.id, on ? [...ALL_SCOPES] : null), setExpanded(on ? center.id : null))} />
                </span>
              }
              onClick={() => open && setExpanded(isExpanded ? null : center.id)}
            />
            {isExpanded && (
              <div className="bg-[#fafafa]">
                <ScopeRows name={center.name} scopes={scopes} onChange={next => set(center.id, next)} />
              </div>
            )}
          </div>
        );
      })}
    </SettingsSection>
  );
};

const timeText = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fa-IR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' });
};

/** what the secretaries did, newest first, as the doctor reads it */
const ActivityLog = ({ centers }: { centers: CenterOption[] }) => {
  const [all, setAll] = useState(false);
  const log = useQuery(activityKey, () => getSecretaryActivity(50, 0), { retry: false, staleTime: 15_000 });
  if (log.isLoading) return <RowsSkeleton rows={2} />;
  if (log.isError) return <LoadFailed onRetry={() => log.refetch()} />;
  const rows = log.data ?? [];
  const shown = all ? rows : rows.slice(0, 5);
  return (
    <SettingsSection title="آخرین فعالیت منشی‌ها" footer="هر تغییری که منشی می‌دهد و هر کاری که برایش مجاز نبوده، اینجا ثبت می‌شود.">
      {rows.length === 0 && <SettingsRow title="هنوز فعالیتی ثبت نشده" />}
      {shown.map((row, index) => {
        const center = row.center_id && centers.length > 1 ? centers.find(candidate => candidate.id === row.center_id)?.name : undefined;
        return (
          <SettingsRow
            key={`${row.at}-${index}`}
            tone={row.allowed ? undefined : 'danger'}
            title={row.allowed ? row.label ?? 'درخواست' : `کار غیرمجاز: ${row.label ?? 'درخواست'}`}
            subtitle={[row.secretary_cell ? formatMobile(row.secretary_cell) : null, center, timeText(row.at)].filter(Boolean).join(' · ')}
          />
        );
      })}
      {!all && rows.length > 5 && <SettingsRow tone="accent" title={`نمایش همهٔ ${toFaDigits(rows.length)} مورد`} onClick={() => setAll(true)} />}
    </SettingsSection>
  );
};

/** The sheet for one secretary: a new invitation (no `item`) or the access of an existing one. */
const SecretarySheet = ({ open, onOpenChange, item, centers }: { open: boolean; onOpenChange: (open: boolean) => void; item: SecretaryAccess | null; centers: CenterOption[] }) => {
  const queryClient = useQueryClient();
  const [cell, setCell] = useState('');
  const [touched, setTouched] = useState<Draft | null>(null);
  const draft: Draft = touched ?? (item ? fromAccess(item, centers) : allOpen(centers));
  const normalized = normalizeCell(cell);
  const grants = toGrants(draft);
  const refresh = () => {
    queryClient.invalidateQueries(secretariesKey);
    queryClient.invalidateQueries(activityKey);
  };
  const done = () => {
    onOpenChange(false);
    setCell('');
    setTouched(null);
  };

  const invite = useMutation(() => inviteSecretary({ cell: normalized as string, centers: grants }), {
    onSuccess: () => {
      toast.success('دعوت ثبت شد. منشی با ورود به پذیرش۲۴ با همین شماره دسترسی می‌گیرد.');
      refresh();
      done();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'دعوت ثبت نشد. دوباره تلاش کنید.')),
  });
  const save = useMutation(() => updateSecretary((item as SecretaryAccess).id, grants), {
    onSuccess: () => {
      toast.success('دسترسی‌ها ذخیره شد.');
      refresh();
      done();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'ذخیره نشد. دوباره تلاش کنید.')),
  });
  const revoke = useMutation(() => revokeSecretary((item as SecretaryAccess).id), {
    onSuccess: () => {
      toast.success('دسترسی منشی قطع شد.');
      refresh();
      done();
    },
    onError: error => toast.error(secretaryErrorMessage(error, 'دسترسی قطع نشد. دوباره تلاش کنید.')),
  });

  const noAccess = grants.length === 0;
  const canSubmit = !noAccess && (item ? true : !!normalized);
  return (
    <DsDrawer open={open} onOpenChange={next => (next ? onOpenChange(true) : done())} title={item ? 'دسترسی منشی' : 'افزودن منشی'} description="تعیین دسترسی منشی">
      <div className={classNames('flex max-h-[85vh] flex-col gap-3 overflow-y-auto px-3 pb-4 pt-3', SETTINGS_PAGE_BG)}>
        {item ? (
          <SettingsSection>
            <SettingsRow icon={UserRound} iconColor="bg-teal-500" title={<bdi dir="ltr">{formatMobile(item.secretary_cell)}</bdi>} subtitle={item.status === 'active' ? 'فعال' : 'منتظر ورود منشی'} />
          </SettingsSection>
        ) : (
          <SettingsSection title="شمارهٔ موبایل منشی" footer={cell !== '' && !normalized ? <span className="text-red-500">شمارهٔ موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹).</span> : 'منشی با همین شماره وارد پذیرش۲۴ می‌شود؛ رمز جدا ندارد.'}>
            <SettingsInput type="tel" inputMode="numeric" autoComplete="off" placeholder="شمارهٔ موبایل منشی (۰۹…)" value={cell} error={cell !== '' && !normalized} onValueChange={setCell} maxLength={14} />
          </SettingsSection>
        )}
        {centers.length === 0 ? (
          <SettingsSection footer="مرکزهای شما هنوز بارگذاری نشده یا مرکزی ثبت نشده است؛ بدون مرکز نمی‌توان منشی دعوت کرد.">
            <SettingsRow title="مرکزی پیدا نشد" />
          </SettingsSection>
        ) : (
          <GrantsEditor centers={centers} draft={draft} onChange={setTouched} />
        )}
        {noAccess && centers.length > 0 && <p className="px-1 text-[12px] text-red-500">حداقل یک مرکز و یک دسترسی را روشن بگذارید.</p>}
        <p className="px-1 text-[12px] leading-[18px] text-[#8a8a8a]">به امور مالی، تعرفه‌ها و تنظیمات پرداخت هیچ منشی‌ای دسترسی ندارد.</p>
        <SettingsButton
          disabled={!canSubmit}
          loading={invite.isLoading || save.isLoading}
          onClick={() => (item ? save.mutate() : invite.mutate())}
        >
          {item ? 'ذخیرهٔ دسترسی‌ها' : 'دعوت منشی'}
        </SettingsButton>
        {item && (
          <SettingsButton variant="plain" className="!text-red-500" loading={revoke.isLoading} onClick={() => revoke.mutate()}>
            قطع دسترسی این منشی
          </SettingsButton>
        )}
      </div>
    </DsDrawer>
  );
};

/**
 * Profile «منشی‌ها»: the doctor's secretaries in one list; a tap opens a sheet to add one or to change what one may do (per center).
 * Below, what the secretaries did. Money, tariffs and settings are never opened to a secretary.
 */
export const SecretariesPanel = ({ onClose }: { onClose: () => void }) => {
  const providerCenters = useUserInfoStore(state => state.info?.provider?.centers) as { id?: string; name?: unknown }[] | undefined;
  const centers = useMemo<CenterOption[]>(
    () => (providerCenters ?? []).filter(center => center.id).map(center => ({ id: String(center.id), name: formatDoctorCenterName(center) })),
    [providerCenters],
  );
  const list = useQuery(secretariesKey, getSecretaries, { retry: false, staleTime: 0 });
  const [sheet, setSheet] = useState<{ item: SecretaryAccess | null } | null>(null);
  const items = list.data ?? [];

  return (
    <>
      {list.isLoading && <RowsSkeleton rows={2} />}
      {list.isError && <LoadFailed onRetry={() => list.refetch()} />}
      {list.isSuccess && (
        <SettingsSection
          title="منشی‌های شما"
          footer={items.length === 0 ? 'منشی با شمارهٔ خودش وارد پذیرش۲۴ می‌شود و فقط مرکزها و بخش‌هایی را می‌بیند که شما انتخاب می‌کنید.' : undefined}
        >
          {items.map(item => (
            <SettingsRow
              key={item.id}
              icon={UserRound}
              iconColor="bg-teal-500"
              title={<bdi dir="ltr">{formatMobile(item.secretary_cell)}</bdi>}
              subtitle={summary(item, centers)}
              onClick={() => setSheet({ item })}
            />
          ))}
          <SettingsRow icon={Plus} iconColor="bg-primary" tone="accent" title="افزودن منشی" onClick={() => setSheet({ item: null })} />
        </SettingsSection>
      )}
      {list.isSuccess && items.length > 0 && <ActivityLog centers={centers} />}
      <SecretarySheet key={sheet?.item?.id ?? 'new'} open={!!sheet} onOpenChange={open => !open && setSheet(null)} item={sheet?.item ?? null} centers={centers} />
    </>
  );
};

export default SecretariesPanel;
