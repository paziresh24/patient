import Skeleton from '@/common/components/atom/skeleton';
import Switch from '@/common/components/atom/switch';
import AppBar from '@/common/components/layouts/appBar';
import {
  SETTINGS_PAGE_BG,
  SettingsActionBar,
  SettingsActionRow,
  SettingsButton,
  SettingsRadio,
  SettingsRow,
  SettingsSection,
} from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { requirePlusUpgrade } from '../../../../lib/plus/plusClient';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, CalendarX, MessageSquarePlus, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  DEFAULT_TOKENS,
  SMS_TOKENS,
  defaultSmsText,
  deleteSmsRule,
  eventLabel,
  getSmsCatalog,
  getSmsRules,
  parseTokens,
  receiverLabel,
  receiversForEvent,
  saveSmsRule,
  smsPreview,
  smsRulesQueryKey,
  stripContent,
  type SmsRule,
  type SmsToken,
} from '../../apis/appointmentNotifications';

const EVENT_ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  'submit-book': { icon: CalendarCheck, color: 'bg-green-500' },
  'delete-book': { icon: CalendarX, color: 'bg-red-500' },
  'remind-book': { icon: CalendarClock, color: 'bg-amber-500' },
};
const eventIcon = (code: string) => EVENT_ICONS[code] ?? EVENT_ICONS['submit-book'];

/** `?sms=new` or `?sms=<index>` opens the editor over the «اعلان‌ها» screen (Android back closes it). */
const QUERY_KEY = 'sms';

const useSmsData = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const rules = useQuery(smsRulesQueryKey(userId), () => getSmsRules(userId as string | number), { enabled: !!userId });
  const catalog = useQuery(['appointment-sms-catalog'], getSmsCatalog, { staleTime: Infinity });
  return { userId, rules, catalog };
};

/** Section in the «اعلان‌ها» screen: the doctor's automatic appointment SMS rules (Nelson «اطلاع‌رسانی»). */
export const AppointmentSmsSection = () => {
  const router = useRouter();
  const { rules } = useSmsData();
  const open = (value: string) =>
    router.push({ query: { ...router.query, [QUERY_KEY]: value } }, undefined, { shallow: true, scroll: false });

  return (
    <>
      <SettingsSection
        title="پیامک خودکار نوبت"
        footer="هنگام ثبت، لغو یا یادآوری نوبت، برای بیمار، منشی یا خودتان پیامک فرستاده می‌شود."
      >
        {rules.isLoading ? (
          <div className="flex min-h-[54px] items-center gap-4 px-4">
            <Skeleton w="26px" h="26px" rounded="full" />
            <Skeleton w="45%" h="0.875rem" rounded="md" />
          </div>
        ) : (
          (rules.data ?? []).map((rule, index) => {
            const { icon, color } = eventIcon(rule.events);
            return (
              <SettingsRow
                key={`${rule.events}:${rule.receivers}:${index}`}
                icon={icon}
                iconColor={color}
                title={`${eventLabel(rule.events)}، پیامک به ${receiverLabel(rule.receivers)}`}
                subtitle={stripContent(rule.content)}
                onClick={() => open(String(index))}
              />
            );
          })
        )}
        <SettingsActionRow icon={MessageSquarePlus} title="پیامک خودکار جدید" onClick={() => open('new')} />
      </SettingsSection>
      <AppointmentSmsEditor />
    </>
  );
};

const AppointmentSmsEditor = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId, rules, catalog } = useSmsData();
  const doctorName = useUserInfoStore(state => `${state.info?.name ?? ''} ${state.info?.family ?? ''}`.trim());
  const param = typeof router.query[QUERY_KEY] === 'string' ? (router.query[QUERY_KEY] as string) : null;
  const editing: SmsRule | null = param && param !== 'new' ? rules.data?.[Number(param)] ?? null : null;
  const open = param === 'new' || !!editing;

  const [event, setEvent] = useState('');
  const [receiver, setReceiver] = useState('');
  const [content, setContent] = useState('');
  const [tokens, setTokens] = useState<SmsToken[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const events = catalog.data?.events ?? [];
  const receivers = useMemo(() => receiversForEvent(event, catalog.data?.receivers ?? []), [event, catalog.data]);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (editing) {
      setEvent(editing.events);
      setReceiver(editing.receivers);
      setContent(stripContent(editing.content));
      setTokens(parseTokens(editing.objectofcontent));
    } else if (events.length) {
      const first = events.find(e => e.name === 'submit-book')?.name ?? events[0].name;
      const to = receiversForEvent(first, catalog.data?.receivers ?? []);
      const who = to.find(r => r.name === 'patient')?.name ?? to[0]?.name ?? '';
      setEvent(first);
      setReceiver(who);
      setContent(defaultSmsText(first, who));
      setTokens([...DEFAULT_TOKENS]);
    }
    // Reset only when the editor opens or the rule changes, not on every catalog refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, events.length]);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const close = () => router.back();
  const refresh = () => queryClient.invalidateQueries(smsRulesQueryKey(userId));

  const save = useMutation(
    async () => {
      if (!editing && !(await requirePlusUpgrade())) return false;
      await saveSmsRule({ userId: userId as string | number, event, receiver, content: content.trim(), tokens });
      return true;
    },
    {
      onSuccess: saved => {
        if (!saved) return;
        toast.success(editing ? 'تغییرات ذخیره شد' : 'پیامک خودکار ساخته شد');
        refresh();
        close();
      },
      onError: () => toast.error('ذخیره نشد؛ دوباره تلاش کنید'),
    },
  );
  const remove = useMutation(() => deleteSmsRule(editing as SmsRule), {
    onSuccess: () => {
      toast.success('پیامک خودکار حذف شد');
      refresh();
      close();
    },
    onError: () => toast.error('حذف نشد؛ دوباره تلاش کنید'),
  });

  if (!open) return null;

  const pickEvent = (name: string) => {
    const to = receiversForEvent(name, catalog.data?.receivers ?? []);
    const who = to.some(r => r.name === receiver) ? receiver : to[0]?.name ?? '';
    // Replace the text only while it is still the default one.
    if (!content.trim() || content === defaultSmsText(event, receiver)) setContent(defaultSmsText(name, who));
    setEvent(name);
    setReceiver(who);
  };
  const pickReceiver = (name: string) => {
    if (!content.trim() || content === defaultSmsText(event, receiver)) setContent(defaultSmsText(event, name));
    setReceiver(name);
  };
  const toggleToken = (id: SmsToken, on: boolean) =>
    setTokens(prev => (on ? [...prev.filter(t => t !== id), id] : prev.filter(t => t !== id)));

  const title = editing ? `${eventLabel(editing.events)}، پیامک به ${receiverLabel(editing.receivers)}` : 'پیامک خودکار جدید';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={classNames(
        'fixed inset-0 z-[60] flex flex-col overflow-y-auto overscroll-contain animate-[profileScreenIn_220ms_cubic-bezier(0.2,0,0,1)]',
        SETTINGS_PAGE_BG,
      )}
    >
      <AppBar title={title} backButton onBackClick={close} notification={false} className={classNames('shrink-0 !shadow-none', SETTINGS_PAGE_BG)} />
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 px-3 pb-6 pt-1">
        {editing ? null : !catalog.data ? (
          <SettingsSection>
            <div className="flex min-h-[46px] items-center px-4">
              <Skeleton w="50%" h="0.875rem" rounded="md" />
            </div>
          </SettingsSection>
        ) : (
          <>
            <SettingsSection title="چه زمانی؟">
              {events.map(item => {
                const { icon, color } = eventIcon(item.name);
                return (
                  <SettingsRow
                    key={item.name}
                    icon={icon}
                    iconColor={color}
                    title={eventLabel(item.name, item.Title)}
                    onClick={() => pickEvent(item.name)}
                    end={<SettingsRadio checked={event === item.name} />}
                  />
                );
              })}
            </SettingsSection>
            <SettingsSection
              title="برای چه کسی؟"
              footer={event === 'remind-book' ? 'یادآور نوبت فقط برای بیمار فرستاده می‌شود.' : undefined}
            >
              {receivers.map(item => (
                <SettingsRow
                  key={item.name}
                  title={receiverLabel(item.name, item.Title)}
                  onClick={() => pickReceiver(item.name)}
                  end={<SettingsRadio checked={receiver === item.name} />}
                />
              ))}
            </SettingsSection>
          </>
        )}

        <SettingsSection title="متن پیامک">
          <label className="block px-4 py-2">
            <textarea
              ref={textRef}
              value={content}
              rows={3}
              maxLength={300}
              onChange={e => setContent(e.target.value)}
              placeholder="متن پیامک را بنویسید"
              className="block w-full resize-none bg-transparent text-[14px] leading-6 text-[#222] outline-none placeholder:text-[#a3a3a3]"
            />
          </label>
        </SettingsSection>

        <SettingsSection title="پیوست به متن" footer="این موارد زیر متن شما در پیامک می‌آید.">
          {SMS_TOKENS.map(token => (
            <SettingsRow
              key={token.id}
              title={token.label}
              onClick={() => toggleToken(token.id, !tokens.includes(token.id))}
              end={
                <span onClick={e => e.stopPropagation()}>
                  <Switch
                    checked={tokens.includes(token.id)}
                    aria-label={token.label}
                    onChange={e => toggleToken(token.id, e.target.checked)}
                  />
                </span>
              }
            />
          ))}
        </SettingsSection>

        <SettingsSection title="پیش‌نمایش">
          <div className="px-4 py-3">
            <p className="w-fit max-w-[85%] whitespace-pre-line rounded-[16px] rounded-ss-[4px] bg-[#EFEFF4] px-3 py-2 text-[13px] leading-6 text-[#222]">
              {smsPreview(content, tokens, doctorName) || '—'}
            </p>
          </div>
        </SettingsSection>

        {editing && (
          <SettingsSection>
            <SettingsRow
              title={confirmDelete ? 'برای حذف دوباره بزنید' : 'حذف این پیامک خودکار'}
              tone="danger"
              onClick={() => (confirmDelete ? remove.mutate() : setConfirmDelete(true))}
            />
          </SettingsSection>
        )}

        <SettingsActionBar>
          <SettingsButton
            loading={save.isLoading || remove.isLoading}
            disabled={!event || !receiver}
            onClick={() => {
              if (!content.trim()) {
                toast.error('متن پیامک را بنویسید');
                textRef.current?.focus();
                return;
              }
              save.mutate();
            }}
          >
            ذخیره
          </SettingsButton>
        </SettingsActionBar>
      </div>
    </div>
  );
};
