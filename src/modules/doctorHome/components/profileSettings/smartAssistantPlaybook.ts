import type { IntakePlaybook, IntakeSuggestions } from '../../apis/chatSettings';

/** Topics the smart assistant can ask about (same catalog as the chat service's settings). */
export const SMART_INTAKE_TOPICS = [
  { id: 'chief_complaint', label: 'علت مراجعه / مشکل اصلی' },
  { id: 'chief_complaint_duration', label: 'مدت مشکل اصلی' },
  { id: 'duration', label: 'مدت علائم' },
  { id: 'severity', label: 'شدت' },
  { id: 'onset', label: 'شروع علائم' },
  { id: 'location', label: 'محل مشکل' },
  { id: 'medications', label: 'داروهای مصرفی' },
  { id: 'allergies', label: 'حساسیت‌ها' },
  { id: 'past_history', label: 'سابقه پزشکی' },
  { id: 'age', label: 'سن' },
  { id: 'gender', label: 'جنسیت' },
  { id: 'pregnancy', label: 'بارداری' },
  { id: 'vitals', label: 'علائم حیاتی' },
  { id: 'attachments_needed', label: 'نیاز به تصویر/فایل' },
  { id: 'contact_preference', label: 'نحوه ارتباط ترجیحی' },
  { id: 'appointment_reason', label: 'دلیل نوبت' },
  { id: 'service_details', label: 'جزئیات خدمت' },
  { id: 'urgency', label: 'فوریت' },
  { id: 'previous_treatments', label: 'درمان‌های قبلی' },
  { id: 'marital_status', label: 'وضعیت تأهل' },
  { id: 'other_symptoms', label: 'سایر علائم' },
  { id: 'associated_symptoms', label: 'علائم همراه' },
  { id: 'smoking_status', label: 'وضعیت مصرف سیگار' },
  { id: 'alcohol_consumption', label: 'مصرف الکل' },
  { id: 'family_history', label: 'سابقه خانوادگی' },
  { id: 'occupation', label: 'شغل' },
];

export const DEFAULT_COMPLETION_MESSAGE = 'پرونده شما را برای پزشک آماده کردم. به محض در دسترس بودن، گفتگو آغاز خواهد شد.';

const labelOf = (id: string) => SMART_INTAKE_TOPICS.find(topic => topic.id === id)?.label ?? id;

/** A label typed by the doctor back to the topic id (free text becomes a stable slug, as the chat service does). */
export const topicIdOf = (label: string) => {
  const trimmed = label.trim();
  if (!trimmed) return null;
  const known = SMART_INTAKE_TOPICS.find(topic => topic.label === trimmed || topic.id === trimmed);
  if (known) return known.id;
  return (
    trimmed
      .slice(0, 48)
      .replace(/\s+/g, '_')
      .replace(/[^\w؀-ۿ-]/g, '')
      .toLowerCase() || null
  );
};

export type IntakeForm = { summary: string; topics: string[]; notes: string[]; maxQuestions: number; completionMessage: string };

/** custom_notes is «summary line, then • notes»; the form shows them apart. */
export const formFromPlaybook = (playbook?: IntakePlaybook | null): IntakeForm => {
  const lines = (playbook?.custom_notes ?? '')
    .split(/\n+/)
    .map(line => line.trim())
    .filter(Boolean);
  const hasSummary = lines.length > 0 && !/^[•\-*]/.test(lines[0]);
  return {
    summary: hasSummary ? lines[0] : '',
    topics: (playbook?.topic_ids ?? []).map(labelOf),
    notes: (hasSummary ? lines.slice(1) : lines).map(line => line.replace(/^[•\-*\s]+/, '')),
    maxQuestions: Math.min(15, Math.max(1, Number(playbook?.max_questions) || 8)),
    completionMessage: playbook?.completion_message?.trim() || DEFAULT_COMPLETION_MESSAGE,
  };
};

export const formFromSuggestions = (suggestions: IntakeSuggestions, previous: IntakeForm): IntakeForm => ({
  ...previous,
  summary: suggestions.summary_reasoning || 'پیشنهاد بر اساس گفتگوهای اخیر شما',
  topics: (suggestions.suggested_topic_ids ?? []).map(labelOf),
  notes: Array.isArray(suggestions.suggested_custom_notes) ? suggestions.suggested_custom_notes.map(String) : [],
});

export const playbookFromForm = (form: IntakeForm): IntakePlaybook => {
  const topicIds = Array.from(new Set(form.topics.map(topicIdOf).filter((id): id is string => !!id)));
  const parts = [form.summary.trim(), ...form.notes.map(note => note.trim()).filter(Boolean).map(note => `• ${note}`)].filter(Boolean);
  const playbook: IntakePlaybook = {
    version: 1,
    template_id: 'blank',
    title: 'دستیار هوشمند پزشک',
    tone: 'warm_professional',
    max_questions: form.maxQuestions,
    topic_ids: topicIds,
    language: 'fa',
  };
  const notes = parts.join('\n').slice(0, 2000);
  if (notes) playbook.custom_notes = notes;
  if (form.completionMessage.trim()) playbook.completion_message = form.completionMessage.trim();
  return playbook;
};
