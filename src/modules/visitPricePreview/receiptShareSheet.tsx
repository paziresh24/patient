/**
 * «اشتراک‌گذاری قبض»: our own minimal sheet (owner 2026-11-14: «دکمه کپی لینک باید سمت راست باشه … خیلی
 * مینیمال‌تر»). A title, one line saying which visit is shared, and one row of equal round actions — «کپی لینک»
 * first (on the right), then Telegram, WhatsApp, SMS, and «بیشتر» = the phone's or the app's own sheet (the
 * doctor profile's share, useShare). No image, no file. The link is the receipt's short link (opens without login).
 */
import useShare from '@/common/hooks/useShare';
import useWebView from '@/common/hooks/useWebView';
import { Check, Link2, Loader2, MessageCircle, MessageSquare, MoreHorizontal, Send, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';

export type ReceiptShareLink = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'error' };

const IC = { 'strokeWidth': 1.75, 'aria-hidden': true } as const;

/** The messengers' own share addresses (the same ones the site already uses on /rate-us), and SMS. */
export function shareTargets(text: string, url: string) {
  const e = encodeURIComponent;
  const full = `${text}\n${url}`;
  return {
    telegram: `https://t.me/share/url?url=${e(url)}&text=${e(text)}`,
    whatsapp: `https://api.whatsapp.com/send?text=${e(full)}`,
    sms: `sms:?&body=${e(full)}`,
  };
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

export function ReceiptShareSheet(props: {
  doctor?: string;
  avatar?: string;
  when?: string;
  center?: string;
  title: string;
  text: string;
  link: ReceiptShareLink;
  onRetry: () => void;
  onClose: () => void;
}) {
  const share = useShare();
  const isWebView = useWebView();
  const [copied, setCopied] = useState(false);
  const [canMore, setCanMore] = useState(false);
  useEffect(() => setCanMore(isWebView || (typeof navigator !== 'undefined' && typeof navigator.share === 'function')), [isWebView]);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const url = props.link.status === 'ready' ? props.link.url : '';
  const loading = props.link.status === 'loading';
  const targets = url ? shareTargets(props.text, url) : null;
  const onCopy = async () => {
    if (!url) return;
    try {
      await copyText(url);
      setCopied(true);
    } catch {
      /* nothing to copy to */
    }
  };

  const action = (key: string, label: string, icon: React.ReactNode, opts: { href?: string; onClick?: () => void; tone?: string }) => {
    const circle = (
      <span
        className={`flex items-center justify-center w-12 h-12 rounded-full bg-slate-100 transition-colors ${
          opts.tone ?? 'text-slate-700'
        } ${url ? '' : 'opacity-40'}`}
      >
        {icon}
      </span>
    );
    const cls = 'flex flex-col items-center gap-1.5 w-14 text-[11px] text-slate-600';
    return opts.href && url ? (
      <a key={key} href={opts.href} target="_blank" rel="noopener noreferrer" className={cls} data-testid={`receipt-share-${key}`}>
        {circle}
        {label}
      </a>
    ) : (
      <button key={key} type="button" className={cls} disabled={!url} onClick={opts.onClick} data-testid={`receipt-share-${key}`}>
        {circle}
        {label}
      </button>
    );
  };

  const subject = [props.doctor, props.when].filter(Boolean).join(' · ');

  return (
    <div className="flex flex-col gap-5" data-testid="receipt-share-sheet">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-slate-900">اشتراک‌گذاری قبض</p>
          {subject && <p className="mt-1 text-xs truncate text-slate-500">{subject}</p>}
        </div>
        <button
          type="button"
          aria-label="بستن"
          className="flex items-center justify-center w-8 h-8 rounded-full shrink-0 bg-slate-100 text-slate-500"
          onClick={props.onClose}
        >
          <X {...IC} size={16} />
        </button>
      </div>

      {props.link.status === 'error' ? (
        <div
          className="flex items-center justify-between h-12 px-4 text-[13px] rounded-xl bg-red-50"
          data-testid="receipt-share-link-error"
        >
          <span className="text-red-700">لینک قبض ساخته نشد.</span>
          <button type="button" className="font-medium text-primary" onClick={props.onRetry}>
            تلاش دوباره
          </button>
        </div>
      ) : (
        <div className="flex gap-3">
          {action(
            'copy',
            copied ? 'کپی شد' : 'کپی لینک',
            loading ? (
              <Loader2 {...IC} size={20} className="animate-spin" />
            ) : copied ? (
              <Check {...IC} size={20} />
            ) : (
              <Link2 {...IC} size={20} />
            ),
            { onClick: onCopy, tone: copied ? 'text-green-600' : undefined },
          )}
          {action('telegram', 'تلگرام', <Send {...IC} size={20} />, { href: targets?.telegram, tone: 'text-[#229ED9]' })}
          {action('whatsapp', 'واتس‌اپ', <MessageCircle {...IC} size={20} />, { href: targets?.whatsapp, tone: 'text-[#1FAF55]' })}
          {action('sms', 'پیامک', <MessageSquare {...IC} size={20} />, { href: targets?.sms })}
          {canMore &&
            action('more', 'بیشتر', <MoreHorizontal {...IC} size={20} />, {
              onClick: () => share({ title: props.title, text: props.text, url }),
            })}
        </div>
      )}
    </div>
  );
}
