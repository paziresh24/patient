import { useUserInfoStore } from '@/modules/login/store/userInfo';
import Card from '.plasmic/Card';
import axios from 'axios';
import { getCookie } from 'cookies-next';
import { useEffect, useMemo, useRef, useState } from 'react';

// کارت فعال‌سازی «خدمات و تعرفه‌ها» برای وقتی که ویجت برای بیماران خاموش است.
// فقط خود پزشک آن را می‌بیند (والد این را چک می‌کند). خرید روی پروفایل انجام نمی‌شود: کلیک پزشک را
// به ابزارک می‌برد و ابزارک پاپ‌آپ پرداخت خودش را باز می‌کند، چون دسترسی ابزارک فقط با ورود خود
// پزشک به ابزارک صادر می‌شود.

const APP_KEY = 'khedmat';
const LOG_URL = 'https://n8n.hosseinzr.ir/webhook/log-webhook';
const SERVICES_URL = 'https://n8n.hosseinzr.ir/webhook/servises';
// خدمات را فقط با user_id برمی‌گرداند؛ ردیف‌های پزشکی که هرگز نخریده center_id ندارند و
// `/servises` برایشان خالی است. اگر این endpoint جواب نداد، به `/servises` برمی‌گردیم.
const OWNER_PREVIEW_URL = 'https://n8n.hosseinzr.ir/webhook/servises-owner-preview';
// لانچر پارامترهای اضافه را به خود ابزارک می‌دهد؛ ابزارک با open_pay پاپ‌آپ پرداخت را خودش باز می‌کند.
const ACTIVATE_URL = 'https://www.paziresh24.com/_/khedmat/launcher/?direct=true&open_pay=1';
const HAMDAST_BILLING = `https://hamdast.paziresh24.com/api/v1/apps/${APP_KEY}/billing`;

const formatPrice = (item: any) => {
  const min = Number(item.price_min).toLocaleString('en-US');
  return item.price_max == null || item.price_max === '' ? min : `${min} تا ${Number(item.price_max).toLocaleString('en-US')}`;
};

const fetchServices = async (userId: string, centerId?: string) => {
  try {
    const { data } = await axios.get(OWNER_PREVIEW_URL, { params: { user_id: userId } });
    if (Array.isArray(data) && data.length) return data;
  } catch {}
  if (!centerId) return [];
  try {
    const { data } = await axios.get(SERVICES_URL, { params: { center_id: centerId, user_id: userId } });
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

const CheckIcon = ({ className }: { className?: string }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 13l4 4L19 7" />
  </svg>
);

interface KhedmatActivationProps {
  profileData: Record<string, any>;
  centerId?: string;
  /** خدماتی که والد از قبل دارد؛ اگر نباشد خودش می‌گیرد. */
  services?: any[];
}

export const KhedmatActivation = ({ profileData, centerId, services: givenServices }: KhedmatActivationProps) => {
  const userInfo = useUserInfoStore(state => state.info);
  const userId = String(profileData?.user_id ?? '');
  const [services, setServices] = useState<any[] | null>(givenServices?.length ? givenServices : null);
  // null = هنوز معلوم نیست؛ پزشکی که اشتراک فعال دارد این کارت را نمی‌بیند.
  const [subscription, setSubscription] = useState<{ active: boolean; hadBefore: boolean } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const viewLogged = useRef(false);

  const variant: 'never_paid' | 'expired' = subscription?.hadBefore ? 'expired' : 'never_paid';

  const log = (event_group: string, detail?: string) => {
    try {
      fetch(LOG_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          event_group,
          doctor_user_id: profileData?.user_id,
          doctor_slug: profileData?.seo?.slug,
          user_id: userInfo?.id,
          terminal_id: getCookie('terminal_id'),
          // ستون service در جدول لاگ از فیلد «sevice» (با همین املا) پر می‌شود.
          sevice: detail,
        }),
      }).catch(() => {});
    } catch {}
  };

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    if (!givenServices?.length) {
      fetchServices(userId, centerId).then(list => {
        if (!cancelled) setServices(list);
      });
    }
    axios
      .get(`${HAMDAST_BILLING}/subscriptions`, { withCredentials: true })
      .then(({ data }) => {
        if (cancelled) return;
        setSubscription({ active: !!data?.has_active_subscription, hadBefore: (data?.history ?? []).length > 0 });
      })
      .catch(() => !cancelled && setSubscription({ active: false, hadBefore: false }));
    return () => {
      cancelled = true;
    };
  }, [userId, centerId]);

  const sortedServices = useMemo(
    () => [...(services ?? [])].sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)),
    [services],
  );

  const visible = !!subscription && !subscription.active && sortedServices.length > 0;

  useEffect(() => {
    if (visible && !viewLogged.current) {
      viewLogged.current = true;
      log('khedmat_activation_view', variant);
    }
  }, [visible]);

  const openApp = () => {
    log('khedmat_click_activation', variant);
    setLeaving(true);
    window.location.href = ACTIVATE_URL;
  };

  const buttonText = variant === 'expired' ? 'برای فعال‌سازی دوباره کلیک کنید' : 'برای فعال‌سازی کلیک کنید';

  if (!visible) return null;

  return (
    // خدمات واقعی پزشک سیاه‌وسفید و قابل اسکرول، با دکمه‌ی فعال‌سازی شناور وسطشان.
    <div dir="rtl" className="relative w-full my-2">
      <div style={{ filter: 'grayscale(100%)' }}>
        <div className="flex gap-[7px] w-full overflow-x-auto items-stretch py-1">
          {sortedServices.map((item, index) => (
            <div key={item.id ?? index} className="w-[220px] min-w-[220px] shrink-0 pointer-events-none" aria-hidden="true">
              <Card
                tiile={item.service}
                priceMin={formatPrice(item)}
                attributes={item.attributes}
                // «SUPPORT» نشانه‌ی «عکس توسط پشتیبانی» است، نه آدرس عکس
                imageLink={typeof item.image_link === 'string' && item.image_link.startsWith('http') ? item.image_link : undefined}
              />
            </div>
          ))}
        </div>
      </div>

      {/* دکمه‌ی شناور؛ لایه‌اش pointer-events ندارد تا اسکرول به کارت‌های زیر برسد */}
      <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
        <button
          type="button"
          onClick={openApp}
          disabled={leaving}
          className="pointer-events-auto inline-flex items-center justify-center gap-2 px-8 py-3 bg-[#00966d] hover:bg-[#007f5c] text-white text-[15px] font-bold rounded-full border-[3px] border-white shadow-[0_8px_24px_-2px_rgba(0,0,0,0.3),0_4px_12px_-2px_rgba(0,150,109,0.4)] transition-all duration-200 hover:scale-105 active:scale-95 select-none disabled:opacity-70"
        >
          <CheckIcon className="w-[18px] h-[18px] shrink-0" />
          <span>{buttonText}</span>
        </button>
      </div>
    </div>
  );
};

export default KhedmatActivation;
