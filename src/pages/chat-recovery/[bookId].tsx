import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';

/**
 * صفحهٔ رانر جایگزینی پزشک — کل Saga با نشست خودِ بیمار (تصمیم #8):
 *   cancel (removeBook = همان سرویس رسید) → استرداد فوری به کیف پول →
 *   suspend → book → پرداخت فاکتور با کیف پول (جریان واقعی فاکتور)
 * همه از وب‌سرویس‌هایی که صفحات رسمی استفاده می‌کنند؛ هر گام fail-soft.
 * رول‌اوت: فقط پزشکانِ allowlist سمت سرور (لایهٔ ۲) + فلگ GB (لایهٔ ۱).
 */

const CENTER_5532 = '5532';
const ONLINE_SERVICE_TYPE = 8;
const LUTHULI_BASE =
  (process.env.NEXT_PUBLIC_CHAT_RECOVERY_API as string) || 'https://luthuli.paziresh24.com';

type StepState = 'wait' | 'run' | 'ok' | 'fail';
interface Step { label: string; state: StepState; detail?: string }

interface Candidate {
  name: string;
  expertise?: string;
  slug: string;
  price_toman?: string;
  price_rial?: number;
  slot_text?: string;
  wait_time_text?: string;
  satisfaction?: number;
  user_center_id?: string;
}

const CARD: React.CSSProperties = {
  display: 'flex', gap: 10, alignItems: 'center',
  background: 'linear-gradient(145deg,rgba(255,255,255,.95),rgba(236,246,255,.85))',
  border: '1px solid rgba(56,97,251,.18)', borderRadius: 18, padding: 12,
  boxShadow: '0 2px 10px rgba(15,23,42,.06)',
};
const BTN_PRIMARY: React.CSSProperties = {
  flex: 1, padding: '11px 0', background: '#3861fb', color: '#fff', border: 'none',
  borderRadius: 12, fontSize: 13, fontWeight: 800, cursor: 'pointer', textAlign: 'center',
};

type Phase = 'loading' | 'card' | 'confirming' | 'running' | 'done' | 'failed' | 'unavailable';

export default function ChatRecoveryRunner() {
  const router = useRouter();
  const { bookId, chatId, mode } = (router.query ?? {}) as Record<string, string | undefined>;
  const [phase, setPhase] = useState<Phase>('loading');
  const [reason, setReason] = useState('');
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [bookIdState] = useState(bookId ?? '');

  const setStep = (label: string, patch: Partial<Step>) =>
    setSteps(prev => prev.map(s => (s.label === label ? { ...s, ...patch } : s)));

  useEffect(() => {
    // اگر داخل صفحهٔ چت (iframe) لود شده‌ایم، پردهٔ ماسک chat-recovery را بردار (مالک ۲۰۲۶-۱۰-۱۱)
    if (typeof window !== 'undefined' && window.parent !== window) {
      window.parent.postMessage({ type: 'CHAT_RECOVERY_MASK_LIFT' }, window.location.origin);
    }
    if (!router.isReady) return;
    if (!bookId) {
      setPhase('unavailable'); setReason('book_id missing'); return;
    }
    let dead = false;
    (async () => {
      try {
        const { default: client } = await import('@/common/apis/client');
        const res = await client.get(`${LUTHULI_BASE}/v1/chat-recovery/suggestion`, {
          params: { book_id: bookId, ...(chatId ? { chat_id: chatId } : {}) },
          timeout: 15000,
        });
        if (dead) return;
        const d = res?.data?.data ?? res?.data;
        if (!d?.available || !d?.candidate) {
          setPhase('unavailable'); setReason(d?.reason || 'not_available'); return;
        }
        setCandidate(d.candidate as Candidate);
        setPhase('card');
      } catch (e: any) {
        if (dead) return;
        setPhase('unavailable'); setReason(e?.message?.slice(0, 80) || 'fetch_failed');
      }
    })();
    return () => { dead = true; };
  }, [router.isReady, bookId, chatId]);

  const stepsFor = (m?: string): Step[] => {
    const all: Step[] = [
      { label: 'لغو نوبت فعلی', state: 'wait' },
      { label: 'برگشت وجه به کیف پول', state: 'wait' },
      { label: 'ثبت نوبت پزشک جایگزین', state: 'wait' },
      { label: 'پرداخت با کیف پول', state: 'wait' },
    ];
    return m === 'cancel' ? all.slice(0, 2) : all;
  };

  const start = (m?: string) => setSteps(stepsFor(m ?? mode));

  const confirmSwitch = useCallback(async () => {
    const list = steps.length ? steps : stepsFor(mode);
    setSteps(list);
    const priceRial = Number(candidate?.price_rial ?? 0);
    const minToman = Math.round(priceRial / 10);
    const { default: client } = await import('@/common/apis/client');

    // ── گام ۰: لغو نوبت فعلی (همان سرویس رسید؛ refund سمت سرور در همان کال) ──
    setStep(list[0].label, { state: 'run' });
    try {
      const rec = await client.get(`/user/v1/book/${CENTER_5532}/${bookId}`, { timeout: 15000 });
      const info = rec?.data?.data?.book ?? rec?.data?.book ?? {};
      const referenceCode = String(info.ref_id ?? info.reference_code ?? '');
      const nationalCode = String(info.patient_info?.national_code ?? '');
      const { default: removeBook } = await import('@/common/apis/services/booking/removeBook');
      const res: any = await removeBook(
        { center_id: CENTER_5532, reference_code: referenceCode, national_code: nationalCode, book_id: String(bookId) },
        false,
      );
      const ok = res?.data?.status === 1 || res?.status === 200;
      if (!ok) throw new Error(res?.data?.message || 'cancel rejected');
      setStep(list[0].label, { state: 'ok' });
    } catch (e: any) {
      setStep(list[0].label, { state: 'fail', detail: e?.message?.slice(0, 100) });
      setPhase('failed'); return;
    }

    // ── گام ۱: انتظار استرداد در کیف پول (bounded؛ کندی katibe مانع ادامه نیست) ──
    setStep(list[1].label, { state: 'run' });
    for (let i = 0; i < 12; i++) {
      try {
        const res = await client.get('/katibe/v1/transactions/balance/p24', { timeout: 8000 });
        const raw = res?.data;
        const bal = Number(raw?.data?.balance ?? raw?.data?.result?.balance ?? raw?.balance ?? NaN);
        if (Number.isFinite(bal) && (!minToman || bal >= minToman)) break;
      } catch { /* retry */ }
      await new Promise(r => setTimeout(r, 5000));
    }
    setStep(list[1].label, { state: 'ok' });

    if (mode !== 'cancel') {
      // ── گام ۲: ثبت نوبت جایگزین (hold → book) ──
      setStep(list[2].label, { state: 'run' });
      let newBookId: string | undefined;
      try {
        const prof = await client.get(`/api/full-profile/${encodeURIComponent(candidate!.slug)}/`, { timeout: 15000 });
        const pf = prof?.data ?? {};
        const centers = pf?.centers ?? pf?.user_centers ?? [];
        const c5532 = centers.find((x: any) => String(x?.id) === CENTER_5532) || centers[0];
        if (!c5532) throw new Error('center 5532 not found');
        const services = c5532?.services ?? c5532?.user_center_services ?? [];
        const svc = (Array.isArray(services) ? services : []).find(
          (s: any) => String(s?.service_type_id) === String(ONLINE_SERVICE_TYPE),
        ) ?? {};
        const ucId = c5532?.user_center_id ?? candidate!.user_center_id;
        const turnsRes = await client.post('/api/getFreeTurns', {
          center_id: CENTER_5532, user_center_id: ucId, server_id: c5532?.server_id ?? '1',
          service_id: svc?.id ?? svc?.service_id ?? '', date: 'today',
        }, { timeout: 15000 });
        const turns = turnsRes?.data?.data?.turns ?? turnsRes?.data?.turns ?? turnsRes?.data ?? [];
        const turn = Array.isArray(turns) ? turns[0] : null;
        if (!turn?.from) throw new Error('no free turn');
        const susp = await client.post('/api/suspend', {
          center_id: CENTER_5532, user_center_id: ucId, server_id: c5532?.server_id ?? '1',
          service_id: svc?.id ?? svc?.service_id ?? '', from: turn.from, to: turn.to ?? turn.from,
        }, { timeout: 15000 });
        const requestCode =
          susp?.data?.data?.request_code ?? susp?.data?.request_code ?? susp?.data?.result?.request_code;
        if (!requestCode) throw new Error('suspend failed');
        const rec = await client.get(`/user/v1/book/${CENTER_5532}/${bookId}`, { timeout: 15000 });
        const info = rec?.data?.data?.book ?? rec?.data?.book ?? {};
        const patient = info.patient_info ?? {};
        const { default: bookApi } = await import('@/common/apis/services/booking/book');
        const booked: any = await bookApi({
          server_id: c5532?.server_id ?? '1',
          request_code: requestCode,
          national_code: patient.national_code ?? '',
          cell: (patient.cell ?? '').replace(/^0/, ''),
          first_name: patient.name ?? '',
          last_name: patient.family ?? '',
          gender: (patient.gender ?? 'male') === 'female' ? 'female' : 'male',
          is_foreigner: false,
          selected_user_id: userStoreId(),
          is_webview: 0,
          center_id: CENTER_5532,
          user_center_id: ucId,
          online_channel: 'hami',
        });
        newBookId = booked?.data?.data?.book_id ?? booked?.data?.book_id;
        if (!newBookId) throw new Error('book failed');
        setStep(list[2].label, { state: 'ok' });
      } catch (e: any) {
        setStep(list[2].label, { state: 'fail', detail: e?.message?.slice(0, 100) });
        setPhase('failed'); return;
      }

      // ── گام ۳: پرداخت فاکتور با کیف پول (جریان واقعی فاکتور) ──
      setStep(list[3].label, { state: 'run' });
      try {
        const { default: consultPayment } = await import('@/common/apis/services/factor/consultPayment');
        await consultPayment({ book_id: String(newBookId), payment_method: 'wallet' });
        setStep(list[3].label, { state: 'ok' });
      } catch (e: any) {
        setStep(list[3].label, { state: 'fail', detail: e?.message?.slice(0, 100) });
        setPhase('failed'); return;
      }
    }

    setPhase('done');
  }, [bookId, candidate, mode, steps]);

  if (!router.isReady || phase === 'loading') {
    return <Shell><Note>در حال بارگذاری پیشنهاد…</Note></Shell>;
  }
  if (phase === 'unavailable') {
    return (
      <Shell>
        <Note>
          <b>پیشنهاد فعالی برای این نوبت نیست.</b>
          <div style={{ marginTop: 6, color: '#94a3b8' }}>این پیشنهاد قبلاً استفاده، منقضی یا غیرفعال شده است.</div>
        </Note>
      </Shell>
    );
  }

  const c = candidate;
  return (
    <Shell>
      <div style={{ maxWidth: 430, margin: '0 auto', padding: '18px 14px 48px' }}>
        <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>جایگزینی پزشک</div>
        <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 14, lineHeight: 2 }}>
          بیشتر از ۲ ساعت از زمان نوبت شما گذشته و دکتر رضایی پاسخ نداده است.
        </div>

        <div style={CARD}>
          <div style={{ width: 46, height: 46, borderRadius: '50%', background: 'linear-gradient(135deg,#5b7cfa,#7c93ff)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: 17 }}>
            {(c?.name || 'د').replace('دکتر ', '').charAt(0)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#334155' }}>{c?.name} · {c?.expertise}</div>
            <div style={{ fontSize: 11.5, color: '#16a34a', fontWeight: 700, marginTop: 3 }}>{c?.slot_text}</div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
              {c?.price_toman} تومان · {c?.wait_time_text} {c?.satisfaction ? `· رضایت ${c.satisfaction}٪` : ''}
            </div>
          </div>
        </div>

        {phase === 'card' && (
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button style={{ flex: 1, padding: '11px 0', background: '#3861fb', color: '#fff', border: 'none', borderRadius: 12, fontSize: 13, fontWeight: 800, cursor: 'pointer' }}
              onClick={() => { start('switch'); setPhase('confirming'); }}>
              پزشک جایگزین
            </button>
            <a style={{ flex: 1, padding: '11px 0', background: '#fff', color: '#dc2626', border: '1.5px solid #eecaca', borderRadius: 12, fontSize: 12.5, fontWeight: 700, textDecoration: 'none', textAlign: 'center' }}
              href={`/receipt/${CENTER_5532}/${bookId}`}>
              لغو نوبت و استرداد وجه
            </a>
          </div>
        )}

        {(phase === 'confirming' || phase === 'running' || phase === 'failed' || phase === 'done') && (
          <div style={{ marginTop: 14, background: '#fff', borderRadius: 18, border: '1px solid #e6eaf0', padding: 16 }}>
            {(steps.length ? steps : stepsFor(mode)).map((s, i) => (
              <div key={s.label + i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginBottom: 8, color: s.state === 'fail' ? '#dc2626' : s.state === 'ok' ? '#16a34a' : '#415062' }}>
                <span style={{ width: 20, height: 20, borderRadius: '50%', background: s.state === 'fail' ? '#fdecec' : s.state === 'ok' ? '#e8f7ef' : '#f1f5f9', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>
                  {s.state === 'ok' ? '✓' : s.state === 'fail' ? '!' : i + 1}
                </span>
                {s.label}{s.detail ? ` — ${s.detail}` : ''}
              </div>
            ))}
            {phase === 'confirming' && (
              <button style={{ width: '100%', padding: '11px 0', background: '#16a34a', color: '#fff', border: 'none', borderRadius: 12, fontSize: 13.5, fontWeight: 800, cursor: 'pointer', marginTop: 6 }}
                onClick={confirmSwitch}>
                تأیید و جایگزینی پزشک
              </button>
            )}
            {phase === 'done' && (
              <a href="/_/chats" style={{ display: 'block', textAlign: 'center', marginTop: 10, background: '#e8f7ef', border: '1px solid #bfe6d2', borderRadius: 12, padding: '10px 0', color: '#16a34a', fontWeight: 700, textDecoration: 'none', fontSize: 13 }}>
                رفتن به گفت‌وگوها
              </a>
            )}
            {phase === 'failed' && (
              <button style={{ width: '100%', padding: '10px 0', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 12, color: '#475569', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', marginTop: 6 }}
                onClick={() => setPhase('card')}>
                تلاش مجدد
              </button>
            )}
          </div>
        )}
      </div>
    </Shell>
  );

  function Shell({ children }: { children: React.ReactNode }) {
    return <div style={{ minHeight: '100vh', background: '#eef1f6', fontFamily: 'IRANSansXV, Tahoma, sans-serif' }}>{children}</div>;
  }
  function Note({ children }: { children: React.ReactNode }) {
    return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', padding: 24, textAlign: 'center', fontSize: 14, lineHeight: 2 }}>{children}</div>;
  }


}
