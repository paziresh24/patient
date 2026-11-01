import Skeleton from '@/common/components/atom/skeleton';
import Switch from '@/common/components/atom/switch';
import { SettingsDone, SettingsInput, SettingsRow, SettingsSection, settingsImageIcon } from '@/common/components/settings/settingsList';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import { MessageCircle, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  type ChannelUpdate,
  type DoctorPlatform,
  type PlatformCatalog,
  type PlatformData,
  fetchDoctorInfo,
  fetchDoctorPlatforms,
  fetchPlatformCatalog,
  updateMessengerChannels,
} from '../../apis/onlineChannels';

/**
 * Online-visit contact channels (port of Nelson OnlineVisitChannelsPage): one row per platform
 * with a switch; fields expand when active. Hami and Eitaa are mutually exclusive, one is required.
 * Content-only; the parent wraps it in a DsDrawer.
 */

type Props = { onClose?: () => void; /** Title of the channels card when the panel sits inside another screen. */ sectionTitle?: string };

const PLATFORM_ORDER: Record<string, number> = { hami: 1, secure_call: 2, telegram: 3, whatsapp: 4, eitaa: 5 };
const SECURE_CALL_NUMBER = '02125015000';
const IRAN_MOBILE_PLACEHOLDER = 'مثال: 09123456789';
const IRAN_MOBILE_INVALID_MESSAGE = 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.';
const isValidIranMobile = (value: string) => /^09\d{9}$/.test(normalizeDigitInput(value, 11));

const normalizeData = (data: PlatformData | null): PlatformData | null => {
  if (!data) return null;
  const out: PlatformData = {};
  Object.entries(data).forEach(([key, value]) => {
    if (value && String(value).trim()) out[key] = String(value).trim();
  });
  return Object.keys(out).length ? out : null;
};

const getFields = (platform: PlatformCatalog, data: PlatformData | null): string[] => {
  if (platform.key_name === 'secure_call' || platform.key_name === 'hami') return [];
  const keys = data ? Object.keys(data).filter(k => data[k] != null) : [];
  if (keys.length) return keys;
  if (platform.key_name === 'eitaa') return ['number', 'username'];
  if (platform.key_name === 'whatsapp') return ['number'];
  if (platform.key_name === 'telegram') return ['username'];
  return ['number', 'username'];
};

const PanelSkeleton = () => (
  <div className="flex flex-1 flex-col gap-3" aria-busy="true" aria-label="در حال بارگذاری...">
    <div className="overflow-hidden rounded-[14px] bg-white py-1">
      {[1, 2, 3, 4].map(i => (
        <div key={i} className="flex min-h-[46px] items-center gap-4 px-4">
          <Skeleton w="26px" h="26px" rounded="full" />
          <Skeleton w="35%" h="0.85rem" rounded="full" className="flex-1" />
          <Skeleton w="40px" h="25px" rounded="full" />
        </div>
      ))}
    </div>
  </div>
);

export const OnlineChannelsPanel = ({ sectionTitle }: Props) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<PlatformCatalog[]>([]);
  const [channels, setChannels] = useState<Map<number, ChannelUpdate>>(new Map());
  const [hasTriedEnableEitaa, setHasTriedEnableEitaa] = useState(false);
  // What the server last had, so the ✓ only shows once something changed.
  const [saved, setSaved] = useState('');

  const hydrate = useCallback(async (showLoading: boolean) => {
    try {
      if (showLoading) setLoading(true);
      setError(null);
      const doctorInfo = await fetchDoctorInfo();
      if (!doctorInfo?.length) throw new Error('اطلاعات پزشک یافت نشد');
      const doctor = doctorInfo[0];
      const [platformsRes, catalogRes] = await Promise.all([fetchDoctorPlatforms(doctor.doctor_id), fetchPlatformCatalog()]);

      const doctorPlatforms = new Map<number, DoctorPlatform>();
      (platformsRes?.list ?? []).forEach(item => doctorPlatforms.set(item.platform_id, item));
      // Eitaa is being retired: show it only to doctors who still have it active.
      const showEitaa = !!doctorPlatforms.get(1)?.is_active;
      const filtered = (catalogRes?.list ?? []).filter(p => p.key_name !== 'eitaa' || (doctorPlatforms.has(p.Id) && showEitaa));

      const map = new Map<number, ChannelUpdate>();
      filtered.forEach(p => {
        const found = doctorPlatforms.get(p.Id);
        map.set(p.Id, { platform_id: p.Id, data: found?.data ?? null, is_active: found?.is_active ?? false });
      });

      setDoctorId(doctor.doctor_id);
      setUserId(String(doctor.user_id ?? doctor.id ?? ''));
      setCatalog(filtered);
      setChannels(map);
      setSaved(JSON.stringify(Array.from(map)));
      if (!showEitaa) setHasTriedEnableEitaa(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری');
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrate(true);
  }, [hydrate]);

  const ordered = useMemo(
    () => [...catalog].sort((a, b) => (PLATFORM_ORDER[a.key_name] ?? 999) - (PLATFORM_ORDER[b.key_name] ?? 999)),
    [catalog],
  );

  const isActive = (key: string) => {
    const platform = catalog.find(p => p.key_name === key);
    return !!(platform && channels.get(platform.Id)?.is_active);
  };

  const setChannel = (platformId: number, next: ChannelUpdate) => setChannels(prev => new Map(prev).set(platformId, next));

  const handleToggle = (platform: PlatformCatalog, checked: boolean) => {
    const current = channels.get(platform.Id);
    if (!current) return;
    if (platform.key_name === 'eitaa' && checked) setHasTriedEnableEitaa(true);
    if (checked && ((platform.key_name === 'hami' && isActive('eitaa')) || (platform.key_name === 'eitaa' && isActive('hami')))) {
      toast.error('امکان فعال‌سازی همزمان پیام‌رسان پذیرش۲۴ و ایتا وجود ندارد.');
      return;
    }
    setChannel(platform.Id, { ...current, is_active: checked });
  };

  const handleInputChange = (platform: PlatformCatalog, field: string, value: string) => {
    const current = channels.get(platform.Id);
    if (!current) return;
    const nextData: PlatformData = { ...(current.data ?? {}) };
    const nextValue = field === 'number' ? normalizeDigitInput(value, 11) : value.trim();
    if (nextValue) nextData[field] = nextValue;
    else delete nextData[field];
    setChannel(platform.Id, { ...current, data: normalizeData(nextData) });
  };

  const validate = (): boolean => {
    const hamiActive = isActive('hami');
    const eitaaActive = isActive('eitaa');
    if (!hamiActive && !eitaaActive) {
      toast.error('حداقل یکی از پیام‌رسان‌های پذیرش۲۴ یا ایتا باید فعال باشد.');
      return false;
    }
    if (hamiActive && eitaaActive) {
      toast.error('فعال‌سازی همزمان پیام‌رسان پذیرش۲۴ و ایتا مجاز نیست.');
      return false;
    }
    for (const platform of ordered) {
      const channel = channels.get(platform.Id);
      if (!channel?.is_active) continue;
      const data = channel.data ?? {};
      const number = String(data.number ?? '').trim();
      const username = String(data.username ?? '').trim();
      if (platform.key_name === 'whatsapp') {
        if (!number) {
          toast.error('برای واتساپ، شماره موبایل الزامی است.');
          return false;
        }
        if (!isValidIranMobile(number)) {
          toast.error(IRAN_MOBILE_INVALID_MESSAGE);
          return false;
        }
      }
      if (platform.key_name === 'eitaa') {
        if (!number || !username) {
          toast.error('برای ایتا، شماره موبایل و نام کاربری الزامی است.');
          return false;
        }
        if (!isValidIranMobile(number)) {
          toast.error(IRAN_MOBILE_INVALID_MESSAGE);
          return false;
        }
      }
      if (platform.key_name === 'telegram' && !username) {
        toast.error('برای تلگرام، نام کاربری الزامی است.');
        return false;
      }
    }
    return true;
  };

  const buildPayload = (): ChannelUpdate[] =>
    ordered.map(platform => {
      const channel = channels.get(platform.Id) ?? { platform_id: platform.Id, data: null, is_active: false };
      const data: PlatformData = { ...(channel.data ?? {}) };
      if (platform.key_name === 'hami' && userId) {
        data.username = userId;
        delete data.user_id;
      }
      if (platform.key_name === 'secure_call') data.number = SECURE_CALL_NUMBER;
      return { platform_id: platform.Id, data: normalizeData(data), is_active: channel.is_active };
    });

  const handleSave = async () => {
    if (!doctorId) {
      toast.error('شناسه پزشک یافت نشد');
      return;
    }
    if (!validate()) return;
    try {
      setSaving(true);
      setError(null);
      await updateMessengerChannels(doctorId, buildPayload());
      toast.success('با موفقیت ذخیره شد');
      // Re-read so the UI matches the server (e.g. Eitaa disappears once disabled).
      await hydrate(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در ذخیره اطلاعات';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PanelSkeleton />;

  if (error && !doctorId) {
    return (
      <div className="flex flex-1 flex-col gap-3">
        <SettingsSection
          title={sectionTitle ?? 'خطای احراز هویت'}
          footer={
            <span role="alert" className="text-red-500">
              {error}
            </span>
          }
        >
          <SettingsRow icon={RotateCw} title="تلاش مجدد" tone="accent" onClick={() => void hydrate(true)} />
        </SettingsSection>
      </div>
    );
  }

  const showEitaaHint = isActive('eitaa') || hasTriedEnableEitaa;
  const dirty = JSON.stringify(Array.from(channels)) !== saved;

  return (
    <div className="flex flex-1 flex-col gap-3">
      <SettingsSection
        title={sectionTitle}
        footer={
          showEitaaHint || error ? (
            <>
              {showEitaaHint && (
                <span className="block">
                  <strong className="font-medium text-[#555]">نکته مهم:</strong> امکان استفاده از ایتا حداکثر تا پایان مرداد ۱۴۰۵ فعال است و
                  پس از آن، ویزیت‌های آنلاین فقط از طریق پیام‌رسان پذیرش۲۴ انجام می‌شود.
                </span>
              )}
              {error && (
                <span role="alert" className="block text-red-500">
                  {error}
                </span>
              )}
            </>
          ) : undefined
        }
      >
        {ordered.flatMap(platform => {
          const channel = channels.get(platform.Id) ?? { platform_id: platform.Id, data: null, is_active: false };
          const fields = getFields(platform, channel.data);
          const row = (
            <SettingsRow
              key={platform.Id}
              icon={platform.logo_url ? settingsImageIcon(platform.logo_url) : MessageCircle}
              iconColor="bg-slate-100"
              title={platform.display_name}
              onClick={() => handleToggle(platform, !channel.is_active)}
              end={
                // The whole row toggles; keep the switch's own tap from toggling twice.
                <span onClick={e => e.stopPropagation()}>
                  <Switch
                    checked={channel.is_active}
                    aria-label={platform.display_name}
                    onChange={e => handleToggle(platform, e.target.checked)}
                  />
                </span>
              }
            />
          );
          if (!fields.length || !channel.is_active) return [row];
          // Fields sit right under their channel, as direct section children (keeps inset dividers).
          return [
            row,
            ...fields.map(field => (
              <SettingsInput
                key={`${platform.Id}-${field}`}
                aria-label={field === 'number' ? 'شماره موبایل' : 'نام کاربری'}
                type={field === 'number' ? 'tel' : 'text'}
                inputMode={field === 'number' ? 'tel' : undefined}
                autoComplete={field === 'number' ? 'tel' : undefined}
                maxLength={field === 'number' ? 11 : undefined}
                placeholder={field === 'number' ? IRAN_MOBILE_PLACEHOLDER : 'نام کاربری'}
                end={channel.data?.[field] ? (field === 'number' ? 'شماره موبایل' : 'نام کاربری') : undefined}
                value={String(channel.data?.[field] ?? '')}
                onChange={e => handleInputChange(platform, field, e.target.value)}
              />
            )),
          ];
        })}
      </SettingsSection>

      {dirty && <SettingsDone label="ذخیره تغییرات" loading={saving} onClick={() => void handleSave()} />}
    </div>
  );
};

export default OnlineChannelsPanel;
