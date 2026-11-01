import { SettingsInput } from '@/common/components/settings/settingsList';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { updateBookingDateRange, updateRefundDelay, type NelsonSettingRecord } from '../../../apis/bookingSettings';
import { bsT } from '../messages';
import { bookingKeys, type BookingSettingsState } from '../useBookingSettings';
import { formatDayOffsetLabel, sanitizeDaysInput, toFaDigits } from '../utils';
import { AccordionCard, ActionArea, Field, Lead, Well } from './accordion';
import { PanelPrimaryButton } from '../../../components/ui';
import { LoadFailed, RowsSkeleton } from './ui';

type Bundle = { bookingDateRange: NelsonSettingRecord[]; refundDelay: NelsonSettingRecord[]; onlinePayment: NelsonSettingRecord[] };
type Settings = NonNullable<BookingSettingsState['settings']>;

const useSavedBundle = (state: BookingSettingsState) => {
  const queryClient = useQueryClient();
  const centerId = String(state.selectedCenter?.id ?? '');
  // The server answered success: keep the cache in step instead of refetching.
  return (patch: Partial<Bundle>) =>
    queryClient.setQueryData<Bundle | undefined>(bookingKeys.settings(state.userId, centerId), old => (old ? { ...old, ...patch } : old));
};

type SectionProps = { state: BookingSettingsState; settings: Settings; open: boolean; onToggle: () => void };

/** State lives here (not in the accordion body) so unsaved edits survive collapsing, as in Nelson's provider. */
const DateRangeSection = ({ state, settings, open, onToggle }: SectionProps) => {
  const saveToCache = useSavedBundle(state);
  const initial = settings.range;
  const center = state.selectedCenter!;
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [saving, setSaving] = useState(false);

  // Nelson validates on save only and clears a field's error as soon as it is edited.
  const [fromError, setFromError] = useState<string | null>(null);
  const [toError, setToError] = useState<string | null>(null);

  const validate = () => {
    const nextFrom = from === '' ? bsT('dateRange', 'fromRequired') : null;
    const nextTo = to === '' ? bsT('dateRange', 'toRequired') : from !== '' && Number(to) < Number(from) ? bsT('dateRange', 'toLessThanFrom') : null;
    setFromError(nextFrom);
    setToError(nextTo);
    return !nextFrom && !nextTo;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const result = await updateBookingDateRange(from, to, { userId: state.userId, centerId: center.id, userCenterId: center.user_center_id });
      if (!result.success) throw new Error('not saved');
      saveToCache({ bookingDateRange: [{ value: JSON.stringify({ from, to }) }] });
      toast.success(bsT('dateRange', 'saveSuccess'));
    } catch {
      toast.error(bsT('dateRange', 'saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const fromLabel = formatDayOffsetLabel(from);
  return (
    <AccordionCard title={bsT('dateRange', 'title')} icon={CalendarDays} open={open} onToggle={onToggle}>
      <Lead>{bsT('dateRange', 'description', { fromLabel, to: toFaDigits(to), dayUnit: bsT('common', 'dayUnit') })}</Lead>
      <Field label={bsT('dateRange', 'fromLabel')} hint={bsT('dateRange', 'fromHint')} error={fromError}>
        <Well>
          <SettingsInput inputMode="numeric" value={toFaDigits(from)} error={!!fromError} aria-label={bsT('dateRange', 'fromLabel')} end={bsT('common', 'dayUnit')} onValueChange={value => { setFrom(sanitizeDaysInput(value)); setFromError(null); }} />
        </Well>
      </Field>
      <Field label={bsT('dateRange', 'toLabel')} hint={bsT('dateRange', 'toHint')} error={toError}>
        <Well>
          <SettingsInput inputMode="numeric" value={toFaDigits(to)} error={!!toError} aria-label={bsT('dateRange', 'toLabel')} end={bsT('common', 'dayUnit')} onValueChange={value => { setTo(sanitizeDaysInput(value)); setToError(null); }} />
        </Well>
      </Field>
      <ActionArea>
        <PanelPrimaryButton loading={saving} onClick={() => void save()}>
          {bsT('common', 'save')}
        </PanelPrimaryButton>
      </ActionArea>
    </AccordionCard>
  );
};

const RefundSection = ({ state, settings, open, onToggle }: SectionProps) => {
  const saveToCache = useSavedBundle(state);
  const center = state.selectedCenter!;
  const [hours, setHours] = useState(settings.refundHours);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const result = await updateRefundDelay(hours, { userId: state.userId, centerId: center.id, userCenterId: center.user_center_id });
      if (!result.success) throw new Error('not saved');
      saveToCache({ refundDelay: [{ value: hours }] });
      toast.success(bsT('cancellation', 'saveSuccess'));
    } catch {
      toast.error(bsT('cancellation', 'saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccordionCard title={bsT('cancellation', 'title')} icon={Undo2} open={open} onToggle={onToggle}>
      <h3 className="px-4 pt-3.5 text-[13px] font-semibold text-primary">{bsT('cancellation', 'subsectionTitle')}</h3>
      <Lead>{bsT('cancellation', 'description', { hours: toFaDigits(hours), hourUnit: bsT('common', 'hourUnit') })}</Lead>
      <Field label={bsT('cancellation', 'hoursLabel')} hint={bsT('cancellation', 'hoursHint')}>
        <Well>
          <SettingsInput inputMode="numeric" value={toFaDigits(hours)} aria-label={bsT('cancellation', 'hoursLabel')} end={bsT('common', 'hourUnit')} onValueChange={value => setHours(sanitizeDaysInput(value))} />
        </Well>
      </Field>
      <ActionArea>
        <PanelPrimaryButton loading={saving} onClick={() => void save()}>
          {bsT('common', 'save')}
        </PanelPrimaryButton>
      </ActionArea>
    </AccordionCard>
  );
};

type OfficeSection = 'dateRange' | 'cancellation';

/** Office center: date-range limit, plus the refund limit when online payment is active (nelson order). */
export const OfficeSections = ({ state }: { state: BookingSettingsState }) => {
  const [active, setActive] = useState<OfficeSection | null>(null);
  const toggle = (id: OfficeSection) => setActive(previous => (previous === id ? null : id));
  const { settings, settingsError, refetchSettings } = state;

  if (settingsError && !settings) return <LoadFailed message={bsT('page', 'settingsLoadError')} onRetry={() => refetchSettings()} />;
  if (!settings) return <RowsSkeleton rows={2} hint={bsT('page', 'loadingHint')} />;

  return (
    <>
      <DateRangeSection state={state} settings={settings} open={active === 'dateRange'} onToggle={() => toggle('dateRange')} />
      {settings.onlinePaymentActive && <RefundSection state={state} settings={settings} open={active === 'cancellation'} onToggle={() => toggle('cancellation')} />}
    </>
  );
};
