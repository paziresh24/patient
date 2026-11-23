import Button from '@/common/components/atom/button/button';
import TextField from '@/common/components/atom/textField';
import { useEffect, useState } from 'react';
import {
  submitLegacyReport,
  submitObjectionAck,
  submitObjectionAssessment,
  submitObjectionEscalation,
} from '../api';
import { toFaDigits } from '../utils/format';

const STEPS = ['بررسی درخواست شما', 'بررسی نوبت کاربر', 'بررسی سوابق بیمار'];

const AssessProgress = () => {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setIndex(value => Math.min(value + 1, STEPS.length - 1)), 2600);
    return () => clearInterval(timer);
  }, []);
  return (
    <ol className="space-y-1.5" aria-live="polite">
      {STEPS.map((label, i) => (
        <li key={label} className={`flex items-center gap-2 text-sm ${i < index ? 'text-green-700' : i === index ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
          <span className={`h-2 w-2 rounded-full ${i < index ? 'bg-green-500' : i === index ? 'animate-pulse bg-primary' : 'bg-slate-300'}`} aria-hidden />
          {label}
        </li>
      ))}
    </ol>
  );
};

type Phase =
  | { name: 'form' }
  | { name: 'assessing' }
  | { name: 'answer'; claim: string; reply: string }
  | { name: 'acked' }
  | { name: 'done'; message: string };

interface ReportReviewFormProps {
  feedbackId: string;
  onClose: () => void;
  /** Inside a sheet that already has the title: no box of its own. */
  bare?: boolean;
}

/** Doctor objects to a review: AI first-pass answer → accept it, or hand it to human support. */
export const ReportReviewForm = ({ feedbackId, onClose, bare }: ReportReviewFormProps) => {
  const [reason, setReason] = useState('');
  const [phase, setPhase] = useState<Phase>({ name: 'form' });
  const [error, setError] = useState('');
  const [escalating, setEscalating] = useState(false);

  const submit = async () => {
    const text = reason.trim();
    if (!text) return;
    setError('');
    setPhase({ name: 'assessing' });
    try {
      const reply = await submitObjectionAssessment(feedbackId, text);
      setPhase({ name: 'answer', claim: text, reply: reply || 'پاسخی تولید نشد؛ لطفاً دوباره تلاش کنید.' });
    } catch (e: any) {
      if (e?.code === 'FEATURE_DISABLED') {
        // Pilot not enabled for this doctor → straight to a support ticket.
        try {
          const ticketId = await submitLegacyReport(feedbackId, text);
          setPhase({
            name: 'done',
            message: ticketId != null ? `درخواست شما با شماره تیکت ${toFaDigits(ticketId)} ثبت شد.` : 'گزارش شما ثبت شد و توسط تیم پشتیبانی بررسی خواهد شد.',
          });
        } catch (legacyError: any) {
          setError(legacyError?.message || 'ثبت گزارش ناموفق بود.');
          setPhase({ name: 'form' });
        }
        return;
      }
      setError(e?.message || 'ثبت گزارش ناموفق بود. لطفاً دوباره تلاش کنید.');
      setPhase({ name: 'form' });
    }
  };

  const escalate = async (claim: string, reply: string) => {
    setEscalating(true);
    setError('');
    try {
      const ticketId = await submitObjectionEscalation(feedbackId, claim, reply);
      setPhase({
        name: 'done',
        message: ticketId != null
          ? `درخواست بررسی شما ثبت شد (تیکت ${toFaDigits(ticketId)}) و کارشناسان پشتیبانی پیگیری می‌کنند.`
          : 'درخواست بررسی شما ثبت شد و کارشناسان پشتیبانی پیگیری می‌کنند.',
      });
    } catch (e: any) {
      setError(e?.message || 'ثبت درخواست بررسی ناموفق بود.');
    } finally {
      setEscalating(false);
    }
  };

  return (
    <div className={bare ? 'space-y-3' : 'mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3'} dir="rtl">
      {!bare && <div className="text-sm font-bold text-slate-800">گزارش تخلف یا خطا</div>}

      {phase.name === 'form' && (
        <>
          <TextField multiLine className="min-h-[84px]" placeholder="علت گزارش را بنویسید..." value={reason} onChange={e => setReason(e.target.value)} />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button size="sm" theme="error" disabled={!reason.trim()} onClick={submit}>
              بررسی درخواست
            </Button>
            <Button size="sm" variant="secondary" onClick={onClose}>
              انصراف
            </Button>
          </div>
        </>
      )}

      {phase.name === 'assessing' && <AssessProgress />}

      {phase.name === 'answer' && (
        <div className="space-y-3">
          <p className="whitespace-pre-line rounded-lg bg-white p-3 text-sm leading-7 text-slate-700">{phase.reply}</p>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={escalating}
              onClick={() => {
                void submitObjectionAck(feedbackId, phase.claim, phase.reply);
                setPhase({ name: 'acked' });
              }}
            >
              پاسخم را گرفتم
            </Button>
            <Button size="sm" variant="secondary" loading={escalating} disabled={escalating} onClick={() => escalate(phase.claim, phase.reply)}>
              درخواست بررسی توسط پشتیبان
            </Button>
          </div>
        </div>
      )}

      {phase.name === 'acked' && <p className="text-sm text-slate-700">خوشحالیم که پاسخ مفید بود. 🌷</p>}
      {phase.name === 'done' && <p className="text-sm text-green-700">{phase.message}</p>}
      {(phase.name === 'acked' || phase.name === 'done') && (
        <Button size="sm" variant="text" onClick={onClose}>
          بستن
        </Button>
      )}
    </div>
  );
};
