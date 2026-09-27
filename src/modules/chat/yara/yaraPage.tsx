/**
 * The gate in front of «یارا» — everything that decides *whether* the page runs,
 * so `yaraChat.tsx` can be nothing but the conversation itself.
 *
 * ### Three states, none of them a 404 and none of them a spinner that never ends
 *
 * | gate reason            | what the patient sees                      |
 * |------------------------|---------------------------------------------|
 * | not mounted            | neutral loading — never a flash of either    |
 * | anything else          | a polite «هنوز فعال نشده» page with a way out|
 * | `null` (allowed)       | the assistant                                |
 *
 * ⛔ **A refused gate is not a 404.** The old `/chat` route `notFound()`s, which is
 * right for an experiment nobody was told about. `/yara` is a destination we will
 * hand to people, so a person who is simply not in the bucket must get a sentence,
 * not a broken link.
 *
 * ### The mounted guard is not cosmetic
 *
 * `useChatGate` reads `window.location.host`, which is absent during SSR, so the
 * server always computes `host_not_allowed`. Rendering that decision would show
 * «فعال نشده» for one frame to an eligible user — and, worse, would make the
 * university host check look like it had fired when it had not. So nothing is
 * decided until the client has mounted.
 *
 * The host allow-list itself is untouched and still fail-closed: a partner or
 * `*.ac.ir` host lands in the "anything else" row, exactly like a disabled flag.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useChatGate } from '../useChatGate';
import YaraChat from './yaraChat';

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div dir="rtl" className="mx-auto flex min-h-screen w-full max-w-2xl flex-col items-center justify-center gap-4 p-6 text-center">
    {children}
  </div>
);

export const YaraPage = () => {
  const gate = useChatGate('page');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // No login wall (owner 2026-09-27): khesht answers anonymous turns and simply
  // archives nothing. The wall turned away 253 of 258 invite clicks in 30 days.
  if (!mounted) {
    return (
      <Shell>
        <p data-testid="yara-loading" data-reason="not_mounted" className="text-sm text-slate-400">
          در حال آماده‌سازی…
        </p>
      </Shell>
    );
  }

  if (!gate.allowed) {
    return (
      <Shell>
        <h1 data-testid="yara-unavailable" className="text-base font-bold text-slate-800">
          یارا هنوز برای حساب شما فعال نشده است.
        </h1>
        <p className="max-w-sm text-sm leading-7 text-slate-600">
          به‌تدریج در دسترس کاربران بیشتری قرار می‌گیرد. تا آن زمان می‌توانید از جستجوی معمولی استفاده کنید.
        </p>
        <Link href="/" prefetch={false} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white">
          بازگشت به صفحه‌ی اصلی
        </Link>
      </Shell>
    );
  }

  return <YaraChat />;
};

export default YaraPage;

