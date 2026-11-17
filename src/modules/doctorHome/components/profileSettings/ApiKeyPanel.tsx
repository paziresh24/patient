import axios from 'axios';
import Skeleton from '@/common/components/atom/skeleton';
import {
  SettingsActionBar,
  SettingsButton,
  SettingsInput,
  SettingsRow,
  SettingsSection,
} from '@/common/components/settings/settingsList';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, Code2, Copy, KeyRound, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { activatePlus } from '../../../../lib/plus/plusClient';
import { DsDrawer } from '../DsDrawer';
import { usePlusSubscription } from './usePlusSubscription';

const API_KEY_URL = 'https://hamdast.paziresh24.com/api/v1/credentials/plus/';
export const API_BASE_URL = 'https://openapi.paziresh24.com';
export const API_DOCS_URL = 'https://developers.paziresh24.com/apis';
const MAX_LABEL = 40;

export type PlusApiKey = { id: string; name: string; api_key: string; created?: string | null };
export type PlusApiKeys = { keys: PlusApiKey[]; plus_active: boolean | null; max?: number };

export const plusApiKeyQueryKey = (userId: unknown) => ['plus-api-keys', userId];

export const fetchPlusApiKeys = async (): Promise<PlusApiKeys> =>
  (await axios.get(API_KEY_URL, { withCredentials: true })).data;

/** The start and end of a key, enough to tell keys apart without putting a whole key on screen. */
export const maskApiKey = (key: string | null | undefined) => {
  const k = String(key ?? '');
  return k.length > 16 ? `${k.slice(0, 6)}••••${k.slice(-4)}` : '••••';
};

/** PocketBase dates ("2026-11-17 10:00:00.000Z") in the Persian calendar. */
export const keyDate = (created: string | null | undefined) => {
  if (!created) return null;
  const d = new Date(created.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' });
};

export const QUICK_START = `curl ${API_BASE_URL}/v1/reviews \\\n  -H "Authorization: Bearer YOUR_API_KEY"`;

const copyText = async (text: string, done: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error('کپی نشد');
  }
};

const failureText = (error: unknown) => {
  const status = (error as { response?: { status?: number } })?.response?.status ?? 0;
  if (status === 403) return 'کلید API فقط با اشتراک پرو ساخته می‌شود';
  if (status === 409) return 'به سقف تعداد کلیدها رسیده‌اید؛ اول یکی را حذف کنید';
  if (status === 401) return 'دوباره وارد حساب شوید';
  return 'الان انجام نشد؛ چند دقیقهٔ دیگر دوباره تلاش کنید';
};

/** Big round icon over the empty page, the same flat colour as the menu row that opens it. */
const Hero = () => (
  <section className="flex flex-col items-center px-6 pb-2 pt-6 text-center">
    <span className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-slate-600 text-white">
      <Code2 size={38} strokeWidth={2} aria-hidden />
    </span>
    <h1 className="mt-4 text-[22px] font-black leading-8 text-[#1c1c1e]">API پذیرش۲۴</h1>
    <p className="mt-1 max-w-[300px] text-[14px] leading-6 text-[#6e6e73]">
      نوبت‌ها، نظرها و پیامک‌های مطب را به نرم‌افزار یا سایت خودتان وصل کنید.
    </p>
  </section>
);

const DocsRow = ({ subtitle }: { subtitle?: string }) => (
  <SettingsRow
    icon={BookOpen}
    iconColor="bg-sky-500"
    title="مستندات APIها"
    subtitle={subtitle}
    onClick={() => window.open(API_DOCS_URL, '_blank', 'noopener')}
  />
);

/** A dark, left-to-right code box with its own copy button. */
const CodeBox = ({ code, onCopy, label }: { code: string; onCopy: () => void; label: string }) => (
  <div dir="ltr" className="relative mx-4 mb-4 mt-1 rounded-[12px] bg-[#1c1c1e] p-3 pe-11">
    <pre className="whitespace-pre-wrap break-all font-mono text-[12px] leading-5 text-[#e5e5ea]">{code}</pre>
    <button
      type="button"
      onClick={onCopy}
      aria-label={label}
      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-[#c7c7cc] active:bg-white/10"
    >
      <Copy size={16} aria-hidden />
    </button>
  </div>
);

/**
 * Pro doctors' API keys: one per program or purpose, each with the doctor's own name for it, so one can be
 * changed or removed without touching the others. Hamdast issues and revokes them.
 */
export const ApiKeyPanel = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const queryClient = useQueryClient();
  const plus = usePlusSubscription();
  const hasPro = !!plus.data?.active;
  const [error, setError] = useState('');
  const [naming, setNaming] = useState(false);
  const [fresh, setFresh] = useState<PlusApiKey | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'renew' | 'remove'; key: PlusApiKey } | null>(null);

  const query = useQuery(plusApiKeyQueryKey(userId), fetchPlusApiKeys, {
    enabled: !!userId,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const keys = query.data?.keys ?? [];
  const max = query.data?.max ?? 10;
  const selected = keys.find(k => k.id === selectedId) ?? null;
  const update = (fn: (keys: PlusApiKey[]) => PlusApiKey[]) =>
    queryClient.setQueryData<PlusApiKeys>(plusApiKeyQueryKey(userId), old => ({
      plus_active: old?.plus_active ?? true,
      max: old?.max,
      keys: fn(old?.keys ?? []),
    }));

  // Pro first when the doctor has none, then ask what the key is for.
  const startCreate = async () => {
    setError('');
    if (!hasPro) {
      if (!(await activatePlus())) return;
      await queryClient.invalidateQueries(['plus-subscription']);
    }
    setNaming(true);
  };

  const issue = useMutation(
    async (body: { name?: string; replace_id?: string }) =>
      (await axios.post(API_KEY_URL, body, { withCredentials: true })).data as PlusApiKey,
    {
      onMutate: () => setError(''),
      onSuccess: (key, body) => {
        setNaming(false);
        setConfirm(null);
        setSelectedId(null);
        update(list => (body.replace_id ? list.map(k => (k.id === body.replace_id ? key : k)) : [...list, key]));
        setFresh(key);
      },
      onError: err => {
        setConfirm(null);
        setError(failureText(err));
      },
    },
  );

  const remove = useMutation(
    async (id: string) => axios.delete(API_KEY_URL, { params: { id }, withCredentials: true }),
    {
      onSuccess: (_res, id) => {
        setConfirm(null);
        setSelectedId(null);
        update(list => list.filter(k => k.id !== id));
        toast.success('کلید حذف شد');
      },
      onError: err => {
        setConfirm(null);
        setError(failureText(err));
      },
    },
  );

  const errorLine = error ? <p className="px-4 text-center text-[13px] text-red-500">{error}</p> : null;
  const sheets = (
    <>
      <NameSheet open={naming} busy={issue.isLoading} onClose={() => setNaming(false)} onSubmit={name => issue.mutate({ name })} />
      <KeySheet apiKey={fresh} onClose={() => setFresh(null)} />
      <KeyActionsSheet
        apiKey={selected}
        onClose={() => setSelectedId(null)}
        onCopy={k => copyText(k.api_key, 'کلید کپی شد')}
        onRenew={k => (setSelectedId(null), setConfirm({ kind: 'renew', key: k }))}
        onRemove={k => (setSelectedId(null), setConfirm({ kind: 'remove', key: k }))}
      />
      <ConfirmSheet
        confirm={confirm}
        busy={issue.isLoading || remove.isLoading}
        onCancel={() => setConfirm(null)}
        onConfirm={() =>
          confirm?.kind === 'renew' ? issue.mutate({ replace_id: confirm.key.id }) : confirm && remove.mutate(confirm.key.id)
        }
      />
    </>
  );

  if (query.isLoading && query.fetchStatus !== 'idle') {
    return (
      <div className="flex flex-col gap-3 pt-6">
        <Skeleton w="4.75rem" h="4.75rem" rounded="full" className="mx-auto" />
        <Skeleton w="60%" h="1.25rem" rounded="md" className="mx-auto" />
        <Skeleton w="100%" h="8rem" rounded="lg" />
      </div>
    );
  }

  // No key yet: what it is for, and one clear action.
  if (keys.length === 0) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <Hero />
        <SettingsSection dividers={false}>
          <DocsRow subtitle="برای برنامه‌نویس شما" />
        </SettingsSection>
        {errorLine}
        <SettingsActionBar>
          <SettingsButton onClick={startCreate}>{hasPro ? 'ساخت کلید API' : 'فعال‌سازی پرو و ساخت کلید'}</SettingsButton>
        </SettingsActionBar>
        {sheets}
      </div>
    );
  }

  const inactive = query.data?.plus_active === false;

  return (
    <div className="flex flex-1 flex-col gap-4 pb-4">
      <SettingsSection
        title="کلیدهای شما"
        dividers={false}
        footer={
          inactive ? (
            <span className="text-amber-700">اشتراک پرو شما تمام شده و کلیدها کار نمی‌کنند؛ با تمدید آن دوباره فعال می‌شوند.</span>
          ) : undefined
        }
      >
        {keys.map(k => (
          <SettingsRow
            key={k.id}
            icon={KeyRound}
            iconColor={inactive ? 'bg-gray-400' : 'bg-slate-600'}
            title={k.name}
            subtitle={
              <>
                <span dir="ltr" className="font-mono">
                  {maskApiKey(k.api_key)}
                </span>
                {keyDate(k.created) ? ` · ${keyDate(k.created)}` : ''}
              </>
            }
            onClick={() => setSelectedId(k.id)}
          />
        ))}
        {keys.length < max && (
          <SettingsRow icon={Plus} iconColor="bg-blue-500" title="ساخت کلید جدید" tone="accent" onClick={startCreate} />
        )}
      </SettingsSection>

      {errorLine}

      <SettingsSection title="شروع سریع" dividers={false}>
        <p className="px-4 pb-2 pt-1 text-[13px] leading-6 text-[#6e6e73]">
          کلید را در هدر <span dir="ltr" className="font-mono text-[12px]">Authorization</span> هر درخواست بفرستید:
        </p>
        <CodeBox code={QUICK_START} label="کپی نمونهٔ درخواست" onCopy={() => copyText(QUICK_START, 'نمونه کپی شد')} />
        <DocsRow />
      </SettingsSection>
      {sheets}
    </div>
  );
};

/** «What is this key for?» — the name the doctor will recognise it by later. */
const NameSheet = ({
  open,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) => {
  const [name, setName] = useState('');
  const close = () => (setName(''), onClose());
  const submit = () => name.trim() && onSubmit(name.trim());
  return (
    <DsDrawer open={open} onOpenChange={next => !next && close()} title="کلید برای کجاست؟">
      <form
        className="flex flex-col gap-3 pb-[env(safe-area-inset-bottom)]"
        onSubmit={event => (event.preventDefault(), submit())}
      >
        <h2 className="text-[18px] font-bold text-[#1c1c1e]">کلید برای کجاست؟</h2>
        <p className="text-[13px] leading-6 text-[#6e6e73]">یک اسم بگذارید که بعداً این کلید را از بقیه تشخیص بدهید.</p>
        <div className="overflow-hidden rounded-[12px] bg-[#f2f2f7]">
          <SettingsInput
            aria-label="اسم کلید"
            placeholder="مثلاً نرم‌افزار مطب یا سایت"
            value={name}
            maxLength={MAX_LABEL}
            autoFocus
            onValueChange={setName}
          />
        </div>
        <SettingsButton type="submit" loading={busy} disabled={!name.trim()}>
          ساخت کلید
        </SettingsButton>
      </form>
    </DsDrawer>
  );
};

/** Right after a key is made: the whole key, once, with what to do with it. */
export const KeySheet = ({ apiKey, onClose }: { apiKey: PlusApiKey | null; onClose: () => void }) => {
  const [copied, setCopied] = useState(false);
  const close = () => (setCopied(false), onClose());
  const copy = async () => {
    if (!apiKey) return;
    await copyText(apiKey.api_key, 'کلید کپی شد');
    setCopied(true);
  };
  return (
    <DsDrawer open={!!apiKey} onOpenChange={next => !next && close()} title="کلید API آماده است">
      <div className="flex flex-col gap-4 pb-[env(safe-area-inset-bottom)]">
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-600">
            <Check size={26} strokeWidth={2.6} aria-hidden />
          </span>
          <h2 className="mt-2 text-[18px] font-bold text-[#1c1c1e]">کلید «{apiKey?.name}» آماده است</h2>
        </div>
        <div dir="ltr" className="rounded-[12px] bg-[#1c1c1e] p-3">
          <p className="break-all font-mono text-[12px] leading-5 text-[#e5e5ea]">{apiKey?.api_key}</p>
        </div>
        <div className="flex gap-2 rounded-[12px] bg-amber-50 p-3 text-[13px] leading-6 text-amber-800">
          <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          <span>این کلید مثل رمز عبور حساب شماست. فقط در همان نرم‌افزار بگذارید و به کسی جز برنامه‌نویس مطمئن ندهید.</span>
        </div>
        <SettingsButton onClick={copied ? close : copy}>
          {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
          {copied ? 'تمام' : 'کپی کلید'}
        </SettingsButton>
      </div>
    </DsDrawer>
  );
};

/**
 * Tapping a key: the key on top (white), its actions underneath in the settings' own grouped cards (grey page),
 * the destructive one in a card of its own.
 */
export const KeyActionsSheet = ({
  apiKey,
  onClose,
  onCopy,
  onRenew,
  onRemove,
}: {
  apiKey: PlusApiKey | null;
  onClose: () => void;
  onCopy: (key: PlusApiKey) => void;
  onRenew: (key: PlusApiKey) => void;
  onRemove: (key: PlusApiKey) => void;
}) => {
  const created = keyDate(apiKey?.created);
  return (
    <DsDrawer open={!!apiKey} onOpenChange={next => !next && onClose()} title={apiKey?.name ?? 'کلید API'} className="!p-0">
      {apiKey && (
        <div className="flex flex-col">
          <div className="flex flex-col items-center px-5 pb-5 pt-3 text-center">
            <span className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-slate-600 text-white">
              <KeyRound size={28} strokeWidth={2} aria-hidden />
            </span>
            <h2 className="mt-3 max-w-full truncate text-[19px] font-bold leading-7 text-[#1c1c1e]">{apiKey.name}</h2>
            <span
              dir="ltr"
              className="mt-2 rounded-full bg-[#f2f2f7] px-3 py-1 font-mono text-[13px] tracking-wide text-[#3a3a3c]"
            >
              {maskApiKey(apiKey.api_key)}
            </span>
            {created && <span className="mt-1.5 text-[12.5px] text-[#8a8a8e]">ساخته‌شده در {created}</span>}
          </div>
          <div className="flex flex-col gap-3 bg-[#F2F2F2] px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <SettingsSection dividers={false}>
              <SettingsRow icon={Copy} iconColor="bg-blue-500" title="کپی کلید" onClick={() => onCopy(apiKey)} />
              <SettingsRow
                icon={RefreshCw}
                iconColor="bg-orange-500"
                title="عوض کردن کلید"
                subtitle="کلید فعلی از کار می‌افتد"
                onClick={() => onRenew(apiKey)}
              />
            </SettingsSection>
            <SettingsSection dividers={false}>
              <SettingsRow icon={Trash2} iconColor="bg-red-500" title="حذف کلید" tone="danger" onClick={() => onRemove(apiKey)} />
            </SettingsSection>
          </div>
        </div>
      )}
    </DsDrawer>
  );
};

const ConfirmSheet = ({
  confirm,
  busy,
  onCancel,
  onConfirm,
}: {
  confirm: { kind: 'renew' | 'remove'; key: PlusApiKey } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) => {
  const remove = confirm?.kind === 'remove';
  const title = remove ? `حذف کلید «${confirm?.key.name}»` : `عوض کردن کلید «${confirm?.key.name}»`;
  return (
    <DsDrawer open={!!confirm} onOpenChange={next => !next && onCancel()} title={title}>
      <div className="flex flex-col gap-3 pb-[env(safe-area-inset-bottom)]">
        <h2 className="text-[18px] font-bold text-[#1c1c1e]">{title}</h2>
        <p className="text-[14px] leading-6 text-[#3a3a3c]">
          {remove
            ? 'نرم‌افزاری که با این کلید کار می‌کند همین حالا قطع می‌شود. کلیدهای دیگرتان دست نمی‌خورند.'
            : 'این کلید همین حالا از کار می‌افتد و باید کلید تازه را در همان نرم‌افزار بگذارید. کلیدهای دیگرتان دست نمی‌خورند.'}
        </p>
        <SettingsButton loading={busy} className={remove ? '!bg-red-500' : ''} onClick={onConfirm}>
          {remove ? 'حذف کلید' : 'عوض کردن کلید'}
        </SettingsButton>
        <SettingsButton variant="plain" disabled={busy} onClick={onCancel}>
          انصراف
        </SettingsButton>
      </div>
    </DsDrawer>
  );
};

export default ApiKeyPanel;
