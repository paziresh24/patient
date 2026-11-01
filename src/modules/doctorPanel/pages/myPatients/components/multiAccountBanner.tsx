import { Row, Section } from './ui';
import { ChevronDown, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { t, tf } from '../messages';
import type { OtherAccountsResponse } from '../types';
import { toPersianNumber } from '../utils/dates';

/** Doctors with more than one account: where the money / appointments of the other accounts are. */
export const MultiAccountBanner = ({ data }: { data: OtherAccountsResponse }) => {
  const [open, setOpen] = useState(false);
  if (data.status !== 'true') return null;

  const count = data.data?.count ?? 0;
  const cells = data.data?.cells ?? [];
  const cell = data.data?.cell ?? '';
  const cost = data.data?.cost ?? 0;

  return (
    <Section>
      <Row
        icon={AlertTriangle}
        title={t('multiAccount', 'header')}
        onClick={() => setOpen(v => !v)}
        end={<ChevronDown size={18} strokeWidth={1.8} className={`text-[#8a8a8a] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />}
      />
      {open ? (
        <div className="flex flex-col gap-2 pb-4 ps-[68px] pe-4 text-[13px] leading-7 text-[#767c86]">
          <p>
            {tf('multiAccount', 'bodyIntro', {
              count: toPersianNumber(count),
              cells: cells.map(c => toPersianNumber(c)).join('، '),
            })}
          </p>
          <p>{t('multiAccount', 'bodyAction')}</p>
          {cell && cost ? <p>{tf('multiAccount', 'balance', { cell: toPersianNumber(cell), cost: toPersianNumber(cost) })}</p> : null}
          <a href="https://t.me/Aidaardani" target="_blank" rel="noopener noreferrer" className="font-medium text-primary">
            {t('multiAccount', 'support')}
          </a>
        </div>
      ) : null}
    </Section>
  );
};

export default MultiAccountBanner;
