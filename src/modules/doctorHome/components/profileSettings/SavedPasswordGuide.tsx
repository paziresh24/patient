import { SettingsActionRow, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { Check, Copy, Globe, KeyRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';

/**
 * Inline guide to a browser-saved insurer password (port of Nelson SavedPasswordGuideModal).
 * chrome:// can't be opened from a web page, so the doctor copies the URL into a new tab.
 */
export type PasswordGuideInsurer = 'tamin' | 'salamat';

const BROWSER_PASSWORD_URLS: Record<PasswordGuideInsurer, string> = {
  tamin: 'chrome://password-manager/passwords/tamin.ir?q=tamin',
  salamat: 'chrome://password-manager/passwords/ihio.gov.ir?q=ihio',
};
const LEGACY_CHROME_PASSWORDS_URL = 'chrome://settings/passwords';
const EDGE_PASSWORDS_URL = 'edge://settings/passwords';

const GUIDE_ITEMS: Array<{ key: PasswordGuideInsurer; label: string; shortLabel: string }> = [
  { key: 'tamin', label: 'سامانه تأمین اجتماعی', shortLabel: 'تأمین اجتماعی' },
  { key: 'salamat', label: 'سامانه بیمه سلامت', shortLabel: 'بیمه سلامت' },
];

const copyPlainText = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall back below
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  try {
    ta.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(ta);
  }
};

export const SavedPasswordGuide = ({ highlight }: { highlight: PasswordGuideInsurer }) => {
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<PasswordGuideInsurer | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const items = [...GUIDE_ITEMS.filter(i => i.key === highlight), ...GUIDE_ITEMS.filter(i => i.key !== highlight)];

  const handleCopy = async (key: PasswordGuideInsurer) => {
    if (await copyPlainText(BROWSER_PASSWORD_URLS[key])) {
      setCopiedKey(key);
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 2500);
      toast.success('آدرس کپی شد! حالا آن را در نوار آدرس تب جدید Paste کنید.');
    } else {
      toast.error('کپی خودکار ممکن نشد — متن آدرس را با موس انتخاب و دستی کپی کنید.');
    }
  };

  return (
    <>
      <SettingsSection>
        <SettingsRow
          icon={KeyRound}
          tone="accent"
          title="رمز عبور را فراموش کرده‌اید؟"
          subtitle="مشاهدهٔ رمز ذخیره‌شده در مرورگر"
          onClick={() => setOpen(v => !v)}
        />
      </SettingsSection>
      {open && (
        <SettingsSection
          title="راهنمای مشاهده رمز عبور ذخیره‌شده در مرورگر"
          footer={
            <>
              <span className="block">این راهنما مخصوص Google Chrome است. اگر صفحه باز نشد:</span>
              <span className="block">
                در Chrome قدیمی‌تر: <code className="select-all break-all">{LEGACY_CHROME_PASSWORDS_URL}</code>
              </span>
              <span className="block">
                در Microsoft Edge: <code className="select-all break-all">{EDGE_PASSWORDS_URL}</code>
              </span>
            </>
          }
        >
          <div className="px-4 pb-2 pt-1 text-[13px] leading-6 text-[#555]">
            <p>اگر قبلاً رمز عبور خود را در مرورگر (Google Chrome) ذخیره کرده‌اید، مراحل زیر را دنبال کنید:</p>
            <ol className="list-decimal ps-5">
              <li>روی دکمهٔ «کپی آدرس» مربوط به سامانهٔ خود کلیک کنید.</li>
              <li>یک تب جدید در مرورگر باز کنید Ctrl + T (در مک ⌘ + T)</li>
              <li>آدرس کپی‌شده را در نوار بالای مرورگر (Address Bar) Paste کرده و Enter بزنید.</li>
            </ol>
          </div>
          {items.flatMap(item => [
            <SettingsRow
              key={item.key}
              icon={Globe}
              title={item.label}
              subtitle={
                <code className="select-all whitespace-normal break-all">{BROWSER_PASSWORD_URLS[item.key]}</code>
              }
              value={highlight === item.key ? 'سامانهٔ فعال شما' : undefined}
            />,
            <SettingsActionRow
              key={`${item.key}-copy`}
              icon={copiedKey === item.key ? Check : Copy}
              title={copiedKey === item.key ? 'کپی شد — حالا در تب جدید Paste کنید' : `کپی آدرس ${item.shortLabel}`}
              onClick={() => void handleCopy(item.key)}
            />,
          ])}
        </SettingsSection>
      )}
    </>
  );
};

export default SavedPasswordGuide;
