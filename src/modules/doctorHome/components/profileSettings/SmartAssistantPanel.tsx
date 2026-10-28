import { SettingsActionRow, SettingsDone, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListChecks, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { apiMessage, autoReplyKey, getAutoReplyFull, getIntakeSuggestions, isRateLimited, saveSmartIntake } from '../../apis/chatSettings';
import { LoadFailed, Note, RowsSkeleton, RowSwitch, SettingsTextArea, Stepper } from './chatSettingsUi';
import { formFromPlaybook, formFromSuggestions, playbookFromForm, SMART_INTAKE_TOPICS, type IntakeForm } from './smartAssistantPlaybook';

const smartKey = [...autoReplyKey, 'smart'] as const;

/** A removable text row (a topic or a note). */
const ListRow = ({ value, placeholder, onChange, onRemove }: { value: string; placeholder: string; onChange: (value: string) => void; onRemove: () => void }) => (
  <div className="flex items-center">
    <div className="min-w-0 flex-1">
      <SettingsInput value={value} placeholder={placeholder} onValueChange={onChange} />
    </div>
    <button type="button" aria-label="حذف" onClick={onRemove} className="me-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#a3a3a3] active:bg-black/[0.06]">
      <X size={18} strokeWidth={1.8} aria-hidden />
    </button>
  </div>
);

/**
 * Profile «دستیار هوشمند»: before the doctor joins a chat, the assistant asks the patient the first questions
 * (reason, symptoms…). Turning it on reads the doctor's recent chats and proposes the topics and notes, which are
 * edited here and saved from the ✓. The simulator of the chat service's page is not part of this screen.
 */
export const SmartAssistantPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const settings = useQuery(smartKey, getAutoReplyFull, { retry: false, staleTime: 0 });
  const [loaded, setLoaded] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [form, setForm] = useState<IntakeForm | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!settings.data || loaded) return;
    setEnabled(!!settings.data.smart_intake_enabled);
    setForm(formFromPlaybook(settings.data.smart_intake_playbook));
    setLoaded(true);
  }, [settings.data, loaded]);

  const persist = useMutation(({ on, next }: { on: boolean; next: IntakeForm }) => saveSmartIntake(on, playbookFromForm(next)), {
    onSuccess: (_data, vars) => {
      // The chat settings screen reads the same flag: set it now instead of waiting for a refetch that may still return the old value.
      queryClient.setQueryData(autoReplyKey, (old: any) => ({ ...(old ?? {}), smart_intake_enabled: vars.on }));
      setDirty(false);
    },
    onError: error => toast.error(apiMessage(error, 'ذخیره نشد.')),
  });

  const cancelledRef = useRef(false);
  const analyse = useMutation(getIntakeSuggestions, {
    onMutate: () => {
      cancelledRef.current = false;
    },
    onSuccess: suggestions => {
      // Switched off again while the suggestions were being made: nothing to turn on.
      if (cancelledRef.current) return;
      const next = formFromSuggestions(suggestions, form as IntakeForm);
      setForm(next);
      setEnabled(true);
      persist.mutate({ on: true, next });
    },
    onError: error =>
      toast.error(isRateLimited(error) ? 'ساخت پیشنهاد هر ۱۰ دقیقه یک‌بار ممکن است. کمی بعد دوباره تلاش کنید.' : apiMessage(error, 'پیشنهاد ساخته نشد.')),
  });

  if (settings.isError) return <LoadFailed onRetry={() => settings.refetch()} />;
  if (!loaded || !form) return <RowsSkeleton rows={3} />;

  const edit = (patch: Partial<IntakeForm>) => {
    setForm({ ...form, ...patch });
    setDirty(true);
  };
  const turnOff = () => {
    cancelledRef.current = true;
    setEnabled(false);
    persist.mutate({ on: false, next: form });
  };
  const hasContent = !!(form.summary || form.topics.length || form.notes.length);
  const unusedTopics = SMART_INTAKE_TOPICS.filter(topic => !form.topics.includes(topic.label));

  return (
    <div className="flex flex-col gap-3">
      {enabled && dirty && <SettingsDone label="ذخیره" loading={persist.isLoading} onClick={() => persist.mutate({ on: true, next: form }, { onSuccess: () => { toast.success('ذخیره شد.'); onClose(); } })} />}

      <SettingsSection footer="در ابتدای گفت‌وگو، سؤال‌های اولیه (علت مراجعه، علائم…) را از بیمار می‌پرسد تا وقتی وارد شدید اطلاعات آماده باشد. تشخیص و ادامهٔ درمان با شماست.">
        <SettingsRow
          icon={Sparkles}
          iconColor="bg-violet-500"
          title="دستیار هوشمند"
          subtitle={analyse.isLoading ? 'در حال بررسی گفت‌وگوهای اخیر شما…' : enabled ? 'روشن' : 'خاموش'}
          onClick={() => (enabled || analyse.isLoading ? turnOff() : analyse.mutate())}
          end={<RowSwitch checked={enabled || analyse.isLoading} label="دستیار هوشمند" onChange={on => (on ? analyse.mutate() : turnOff())} />}
        />
      </SettingsSection>

      {!enabled && !analyse.isLoading && (
        <Note>با روشن کردن، از روی گفت‌وگوهای اخیر شما پیشنهاد ساخته و ذخیره می‌شود؛ بعد هر چیزی را می‌توانید ویرایش کنید.</Note>
      )}

      {enabled && hasContent && (
        <>
          <SettingsSection title="دستور کلی" footer="خلاصه اینکه دستیار چه کاری باید انجام دهد.">
            <SettingsTextArea rows={3} value={form.summary} onChange={event => edit({ summary: event.target.value })} placeholder="مثلاً: در ابتدای گفت‌وگو علت مراجعه و علائم اصلی را بپرس" />
          </SettingsSection>

          <SettingsSection title="موضوعاتی که باید پرسیده شود">
            {form.topics.map((topic, index) => (
              <ListRow key={index} value={topic} placeholder="موضوع" onChange={value => edit({ topics: form.topics.map((t, i) => (i === index ? value : t)) })} onRemove={() => edit({ topics: form.topics.filter((_, i) => i !== index) })} />
            ))}
            <SettingsActionRow icon={Plus} title="افزودن موضوع" onClick={() => edit({ topics: [...form.topics, ''] })} />
          </SettingsSection>
          {unusedTopics.length > 0 && (
            <div className="-mt-1 flex flex-wrap gap-2 px-1">
              {unusedTopics.slice(0, 8).map(topic => (
                <button key={topic.id} type="button" onClick={() => edit({ topics: [...form.topics.filter(Boolean), topic.label] })} className="rounded-full bg-white px-3 py-1.5 text-[13px] text-[#444] active:bg-black/[0.06]">
                  + {topic.label}
                </button>
              ))}
            </div>
          )}

          <SettingsSection title="نکات مهم برای دستیار" footer="دستورهای کوتاه و واضح بنویسید.">
            {form.notes.map((note, index) => (
              <ListRow key={index} value={note} placeholder="مثلاً: اگر درد قفسه سینه گفت، فوراً به اورژانس ارجاع بده" onChange={value => edit({ notes: form.notes.map((n, i) => (i === index ? value : n)) })} onRemove={() => edit({ notes: form.notes.filter((_, i) => i !== index) })} />
            ))}
            <SettingsActionRow icon={Plus} title="افزودن نکته" onClick={() => edit({ notes: [...form.notes, ''] })} />
          </SettingsSection>

          <SettingsSection title="تعداد پرسش‌ها">
            <div className="flex min-h-[56px] items-center justify-between gap-3 px-4">
              <span className="text-[15px] text-[#222]">حداکثر پرسش از بیمار</span>
              <Stepper label="حداکثر پرسش" value={form.maxQuestions} min={1} unit="پرسش" onChange={value => edit({ maxQuestions: Math.min(15, value) })} />
            </div>
          </SettingsSection>

          <SettingsSection title="پیام پایان" footer="بعد از آخرین پرسش برای بیمار فرستاده می‌شود.">
            <SettingsTextArea rows={3} value={form.completionMessage} onChange={event => edit({ completionMessage: event.target.value })} />
          </SettingsSection>

          <SettingsSection footer="پیشنهاد تازه از روی گفت‌وگوهای اخیر می‌سازد و دستور فعلی را جایگزین می‌کند. هر ۱۰ دقیقه یک‌بار.">
            <SettingsActionRow icon={RefreshCw} title="ساخت دوبارهٔ پیشنهاد" loading={analyse.isLoading} onClick={() => analyse.mutate()} />
          </SettingsSection>
        </>
      )}
    </div>
  );
};

export default SmartAssistantPanel;
