import { SettingsRadio } from '@/common/components/settings/settingsList';
import { getLifecycle, lifecycleKey, registerLifecycleDoctorSlug, updateLifecycle } from '@/modules/doctorHome/apis/chatSettings';
import { RowSwitch } from '@/modules/doctorHome/components/profileSettings/chatSettingsUi';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, MessageCircle, MessageCircleQuestion, Timer, AlertTriangle, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { fetchDoctorSlug } from '../../../apis/bookingSettings';
import { bsT } from '../messages';
import {
  CHAT_IDLE_HOURS_MAX,
  CHAT_IDLE_HOURS_MIN,
  CHAT_LIFETIME_DAYS_MAX,
  CHAT_LIFETIME_DAYS_MIN,
  CHAT_REPLY_DAYS_MAX,
  CHAT_REPLY_DAYS_MIN,
  buildChatLifecycleSavePayload,
  clampIdleHours,
  clampLifetimeDays,
  clampLifetimeHours,
  clampReplyDays,
  effectiveValue,
  formFromBundle,
  isAfterCloseSectionDirty,
  isAutoCloseSectionDirty,
  isIdleHoursGteLifetimeHours,
  lifetimeDaysToHours,
  lifetimeHoursToDays,
  parseChatLifecycleBundle,
  toFaDigits,
  type ChatClosedMode,
  type ChatLifecycleForm,
} from '../utils';
import { AccordionCard, ActionArea, Field, Lead } from './accordion';
import { ResetButton, WheelField } from './numberWheelSheet';
import { PanelIcon, PanelPrimaryButton } from '../../../components/ui';
import { LoadFailed, RowsSkeleton } from './ui';

type SectionId = 'chatAutoClose' | 'chatAfterClose';

const MODES: Array<{ value: ChatClosedMode; title: 'modeDirectTitle' | 'modeRequestTitle' | 'modeReadOnlyTitle'; hint: 'modeDirectHint' | 'modeRequestHint' | 'modeReadOnlyHint'; icon: LucideIcon }> = [
  { value: 'DIRECT_REPLY', title: 'modeDirectTitle', hint: 'modeDirectHint', icon: MessageCircle },
  { value: 'REQUEST_ONLY', title: 'modeRequestTitle', hint: 'modeRequestHint', icon: MessageCircleQuestion },
  { value: 'READ_ONLY', title: 'modeReadOnlyTitle', hint: 'modeReadOnlyHint', icon: Lock },
];

/** Chat-lifecycle bundle of the online-visit center (hami chat service), cached under the same key as the profile screen. */
const useChatLifecycle = () => {
  const query = useQuery(lifecycleKey, getLifecycle, { staleTime: 60_000, retry: 1 });
  const bundle = useMemo(() => (query.data ? parseChatLifecycleBundle(query.data) : null), [query.data]);
  return { bundle, isError: query.isError && !bundle, refetch: query.refetch };
};

const SwitchRow = ({ title, subtitle, checked, overridden, onChange, onReset }: { title: string; subtitle: string; checked: boolean; overridden: boolean; onChange: (on: boolean) => void; onReset: () => void }) => (
  <div role="button" tabIndex={0} onClick={() => onChange(!checked)} onKeyDown={event => (event.key === 'Enter' || event.key === ' ') && onChange(!checked)} className="flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-3 transition-colors duration-150 active:bg-gray-50">
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-medium leading-6 text-[#222]">{title}</span>
      <span className="mt-0.5 block text-[12.5px] leading-5 text-[#767c86]">{subtitle}</span>
    </span>
    <span className="flex shrink-0 items-center gap-1" onClick={event => event.stopPropagation()}>
      {overridden && <ResetButton onClick={onReset} />}
      <RowSwitch checked={checked} label={title} onChange={onChange} />
    </span>
  </div>
);

const ModeRow = ({ card, selected, onSelect }: { card: (typeof MODES)[number]; selected: boolean; onSelect: () => void }) => {
  const Icon = card.icon;
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-start transition-colors duration-150 active:bg-gray-50">
      <PanelIcon icon={Icon} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-6 text-[#222]">{bsT('chatLifecycle', card.title)}</span>
        <span className="mt-0.5 block text-[12.5px] leading-5 text-[#767c86]">{bsT('chatLifecycle', card.hint)}</span>
      </span>
      <SettingsRadio checked={selected} />
    </button>
  );
};

const LifecycleSections = ({ bundle }: { bundle: NonNullable<ReturnType<typeof useChatLifecycle>['bundle']> }) => {
  const queryClient = useQueryClient();
  const storeSlug = useUserInfoStore(s => s.info?.provider?.slug);
  const [form, setForm] = useState<ChatLifecycleForm>(() => formFromBundle(bundle));
  const [baseline, setBaseline] = useState<ChatLifecycleForm>(() => formFromBundle(bundle));
  const [saving, setSaving] = useState<SectionId | null>(null);
  const [active, setActive] = useState<SectionId | null>(null);
  const { defaults } = bundle;

  const setField = <K extends keyof ChatLifecycleForm>(field: K, value: ChatLifecycleForm[K]) => setForm(previous => ({ ...previous, [field]: value }));
  const inherit = <K extends keyof ChatLifecycleForm>(field: K) => setField(field, null as ChatLifecycleForm[K]);
  const toggle = (id: SectionId) => setActive(previous => (previous === id ? null : id));

  /** Nelson registers the doctor's slug in a GrowthBook saved group after a successful save; failures are silent. */
  const registerSlug = async () => {
    try {
      const slug = storeSlug?.trim() || (await fetchDoctorSlug());
      if (slug) await registerLifecycleDoctorSlug(slug);
    } catch {
      /* best effort */
    }
  };

  const save = async (section: SectionId) => {
    if (saving) return;
    setSaving(section);
    const payload = buildChatLifecycleSavePayload(form);
    if (section === 'chatAutoClose' && payload.auto_close_hours != null) payload.auto_close_hours = clampLifetimeHours(payload.auto_close_hours);
    try {
      const data = await updateLifecycle(payload);
      queryClient.setQueryData(lifecycleKey, data);
      const next = formFromBundle(parseChatLifecycleBundle(data));
      setForm(next);
      setBaseline(next);
      toast.success(bsT('chatLifecycle', 'saveSuccess'));
      void registerSlug();
    } catch {
      toast.error(bsT('chatLifecycle', 'saveFailed'));
    } finally {
      setSaving(null);
    }
  };

  const lifetime = effectiveValue(form.auto_close_hours, defaults.auto_close_hours);
  const idle = effectiveValue(form.auto_close_idle_hours, defaults.auto_close_idle_hours);
  const lifetimeHours = lifetime != null && Number.isFinite(Number(lifetime)) ? clampLifetimeHours(Number(lifetime)) : null;
  const idleHours = idle != null && Number.isFinite(Number(idle)) ? clampIdleHours(Number(idle)) : null;
  const conflict = lifetimeHours != null && isIdleHoursGteLifetimeHours(lifetimeHours, idleHours);
  const lifetimeDays = lifetime != null && Number(lifetime) > 0 ? lifetimeHoursToDays(Number(lifetime)) : CHAT_LIFETIME_DAYS_MIN;

  const mode = effectiveValue(form.closed_chat_mode, defaults.closed_chat_mode) ?? 'DIRECT_REPLY';
  const daysLimit = effectiveValue(form.closed_reply_days_limit, defaults.closed_reply_days_limit);
  const requireReason = effectiveValue(form.require_reopen_reason, defaults.require_reopen_reason) ?? false;
  const allowRetry = form.allow_reopen_after_rejection != null ? form.allow_reopen_after_rejection : defaults.allow_reopen_after_rejection !== false;

  const saveButton = (section: SectionId, dirty: boolean) => (
    <ActionArea>
      <PanelPrimaryButton disabled={!dirty || !!saving} loading={saving === section} onClick={() => void save(section)}>
        {bsT('common', 'save')}
      </PanelPrimaryButton>
    </ActionArea>
  );

  return (
    <>
      <AccordionCard title={bsT('chatLifecycle', 'autoCloseTitle')} icon={Timer} open={active === 'chatAutoClose'} onToggle={() => toggle('chatAutoClose')}>
        <Lead>{bsT('chatLifecycle', 'autoCloseLead')}</Lead>
        <Field label={bsT('chatLifecycle', 'lifetimeLabel')} hint={bsT('chatLifecycle', 'lifetimeHint', { days: toFaDigits(lifetimeDays) })}>
          <WheelField
            value={lifetime != null ? lifetimeHoursToDays(Number(lifetime)) : null}
            min={CHAT_LIFETIME_DAYS_MIN}
            max={CHAT_LIFETIME_DAYS_MAX}
            unit="days"
            onChange={days => setField('auto_close_hours', lifetimeDaysToHours(clampLifetimeDays(days)))}
            onReset={form.auto_close_hours != null ? () => inherit('auto_close_hours') : undefined}
          />
        </Field>
        <Field
          label={bsT('chatLifecycle', 'idleLabel')}
          hint={bsT('chatLifecycle', 'idleHint', { hours: toFaDigits(idleHours ?? 0) })}
          footer={
            conflict && lifetimeHours != null ? (
              <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-5 text-amber-700" role="note">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
                {bsT('chatLifecycle', 'idleLifetimeConflictHint', { days: toFaDigits(lifetimeHoursToDays(lifetimeHours)), hours: toFaDigits(lifetimeHours) })}
              </p>
            ) : null
          }
        >
          <WheelField
            value={idle != null ? clampIdleHours(idle) : null}
            min={CHAT_IDLE_HOURS_MIN}
            max={CHAT_IDLE_HOURS_MAX}
            unit="hours"
            onChange={hours => setField('auto_close_idle_hours', clampIdleHours(hours))}
            onReset={form.auto_close_idle_hours != null ? () => inherit('auto_close_idle_hours') : undefined}
          />
        </Field>
        {saveButton('chatAutoClose', isAutoCloseSectionDirty(form, baseline))}
      </AccordionCard>

      <AccordionCard title={bsT('chatLifecycle', 'afterCloseTitle')} icon={Lock} open={active === 'chatAfterClose'} onToggle={() => toggle('chatAfterClose')}>
        <Lead>{bsT('chatLifecycle', 'afterCloseLead')}</Lead>
        <p id="bs-modes-label" className="px-4 pb-1 pt-3.5 text-[15px] font-medium leading-6 text-[#222]">
          {bsT('chatLifecycle', 'modesAria')}
        </p>
        <div role="radiogroup" aria-labelledby="bs-modes-label" className="flex flex-col divide-y divide-black/[0.06]">
          {MODES.map(card => {
            const selected = mode === card.value;
            const direct = card.value === 'DIRECT_REPLY';
            return (
              <div key={card.value}>
                <ModeRow card={card} selected={selected} onSelect={() => setField('closed_chat_mode', card.value)} />
                {selected && card.value !== 'READ_ONLY' && (
                  <div className="flex flex-col divide-y divide-black/[0.06] border-t border-black/[0.06] bg-[#FAFAFA]">
                    <Field label={bsT('chatLifecycle', direct ? 'replyDaysDirectLabel' : 'replyDaysRequestLabel')} hint={bsT('chatLifecycle', direct ? 'replyDaysDirectHint' : 'replyDaysRequestHint')}>
                      <WheelField
                        value={daysLimit != null ? clampReplyDays(daysLimit) : null}
                        min={CHAT_REPLY_DAYS_MIN}
                        max={CHAT_REPLY_DAYS_MAX}
                        unit="days"
                        onChange={days => setField('closed_reply_days_limit', clampReplyDays(days))}
                        onReset={form.closed_reply_days_limit != null ? () => inherit('closed_reply_days_limit') : undefined}
                      />
                    </Field>
                    {!direct && (
                      <>
                        <p className="px-4 pb-0.5 pt-3.5 text-[13px] font-medium text-primary">{bsT('chatLifecycle', 'requestSettingsTitle')}</p>
                        <SwitchRow
                          title={bsT('chatLifecycle', 'requireReasonLabel')}
                          subtitle={bsT('chatLifecycle', 'requireReasonHint')}
                          checked={requireReason}
                          overridden={form.require_reopen_reason != null}
                          onChange={on => setField('require_reopen_reason', on)}
                          onReset={() => inherit('require_reopen_reason')}
                        />
                        <SwitchRow
                          title={bsT('chatLifecycle', 'allowRetryLabel')}
                          subtitle={bsT('chatLifecycle', 'allowRetryHint')}
                          checked={!!allowRetry}
                          overridden={form.allow_reopen_after_rejection != null}
                          onChange={on => setField('allow_reopen_after_rejection', on)}
                          onReset={() => inherit('allow_reopen_after_rejection')}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {saveButton('chatAfterClose', isAfterCloseSectionDirty(form, baseline))}
      </AccordionCard>
    </>
  );
};

/** Online-visit center: the two chat-lifecycle accordions (nelson's ChatLifecyclePanel). */
export const ChatSections = () => {
  const { bundle, isError, refetch } = useChatLifecycle();
  if (isError) return <LoadFailed message={bsT('chatLifecycle', 'loadError')} onRetry={() => refetch()} />;
  if (!bundle) return <RowsSkeleton rows={2} hint={bsT('page', 'loadingHint')} />;
  return <LifecycleSections bundle={bundle} />;
};
