import Card from '@/common/components/atom/card';
import Text from '@/common/components/atom/text';
import ChevronIcon from '@/common/components/icons/chevron';
import classNames from '@/common/utils/classNames';
import { useEffect, useState } from 'react';
import LegalPageLayout, { LegalPageTitle } from '../components/legalPageLayout';
import { parseRulesBody, PROVIDER_RULES_LINKS, RULES_DOCS, RulesDoc } from '../constants/rulesContent';

const RulesBody = ({ body }: { body: string }) => (
  <div className="space-y-3">
    {parseRulesBody(body).map((b, i) =>
      b.kind === 'h' ? (
        <Text key={i} as="h3" fontWeight="bold" fontSize="sm" className="pt-2 text-slate-900">
          {b.text}
        </Text>
      ) : b.kind === 'ul' ? (
        <ul key={i} className="list-disc space-y-2 ps-5 marker:text-slate-400">
          {b.items!.map(item => (
            <li key={item.slice(0, 40)} className="text-justify text-sm leading-7 text-slate-700">
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <Text key={i} as="p" fontSize="sm" className="text-justify leading-7 text-slate-700">
          {b.text}
        </Text>
      ),
    )}
  </div>
);

const RulesItem = ({ doc, open, onToggle }: { doc: RulesDoc; open: boolean; onToggle: () => void }) => (
  <section id={doc.id} className="scroll-mt-24 border-t border-slate-100 first:border-t-0">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-center justify-between gap-3 px-4 py-4 text-start md:px-6"
    >
      <span className="text-sm font-bold leading-6 text-slate-900 md:text-base">{doc.title}</span>
      <ChevronIcon dir={open ? 'top' : 'bottom'} className="shrink-0 text-slate-400" />
    </button>
    {open && (
      <div className="px-4 pb-5 md:px-6">
        {doc.updatedAt && (
          <Text as="p" fontSize="xs" className="mb-3 text-slate-400">
            آخرین به‌روزرسانی: {doc.updatedAt}
          </Text>
        )}
        <RulesBody body={doc.body} />
      </div>
    )}
  </section>
);

/** One page for the rules that lived under /home/ on the retired WordPress, grouped by who they are for. */
export const Rules = () => {
  const [openId, setOpenId] = useState<string>('booking');

  // a link like /rules/#online-visit opens that document
  useEffect(() => {
    let hash = '';
    try {
      hash = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return; // a malformed #fragment just opens the default document
    }
    if (hash && RULES_DOCS.some(d => d.id === hash)) {
      setOpenId(hash);
      requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: 'start' }));
    }
  }, []);

  return (
    <LegalPageLayout
      dir="rtl"
      breadcrumbs={[{ text: 'خانه', href: '/' }, { text: 'قوانین و مقررات' }]}
      headerVariant="plain"
      title={<LegalPageTitle>قوانین و مقررات پذیرش۲۴</LegalPageTitle>}
    >
      <div className="flex flex-col gap-3">
        <Text as="h2" fontWeight="semiBold" fontSize="sm" className="px-1 text-slate-500">
          برای بیماران
        </Text>
        <Card className={classNames('!overflow-hidden !rounded-2xl !p-0 shadow-card')}>
          {RULES_DOCS.map(doc => (
            <RulesItem key={doc.id} doc={doc} open={openId === doc.id} onToggle={() => setOpenId(openId === doc.id ? '' : doc.id)} />
          ))}
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        <Text as="h2" fontWeight="semiBold" fontSize="sm" className="px-1 text-slate-500">
          برای پزشکان و مراکز درمانی
        </Text>
        <Card className="!overflow-hidden !rounded-2xl !p-0 shadow-card">
          {PROVIDER_RULES_LINKS.map(link => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener"
              className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-4 first:border-t-0 md:px-6"
            >
              <span className="text-sm font-bold leading-6 text-slate-900 md:text-base">{link.title}</span>
              <ChevronIcon dir="left" className="shrink-0 text-slate-400" />
            </a>
          ))}
        </Card>
      </div>
    </LegalPageLayout>
  );
};

export default Rules;
