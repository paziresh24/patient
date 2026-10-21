import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import { useDoctorExpertise } from '@/common/apis/services/doctor/getDoctorExpertise';
import Skeleton from '@/common/components/atom/skeleton';
import Switch from '@/common/components/atom/switch';
import {
  SettingsActionBar,
  SettingsActionRow,
  SettingsButton,
  SettingsRadio,
  SettingsRow,
  SettingsSection,
} from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery } from '@tanstack/react-query';
import { toPng } from 'html-to-image';
import { Check, Printer, Share } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { useOnlineVisitBookingInfo, useProfileShortLink } from '../../apis/profileShare';
import { useSelectedCenterStore } from '../../store/selectedCenter';
import { getOnlineVisitCenter } from '../../utils/centers';
import DeskKitPoster, { type PosterContent, type PosterFormat } from './DeskKitPoster';

/**
 * «نسخهٔ چاپی برای مطب» (ported from Nelson DeskKitSheet): booking/online poster in A4/A6/story,
 * one page per office, printed through a body-level portal (print rules in styles/globals.css),
 * and a 1080x1920 share image via html-to-image.
 */
export type DeskKitPanelProps = { onClose: () => void };

type DeskKitCenter = { id: string; name: string; address: string | null; phone: string | null };

const CONTENTS: Array<{ id: PosterContent; label: string }> = [
  { id: 'booking', label: 'نوبت حضوری' },
  { id: 'online', label: 'ویزیت آنلاین' },
];

const FORMATS: Array<{ id: PosterFormat; label: string }> = [
  { id: 'a4', label: 'پوستر (A4)' },
  { id: 'a6', label: 'کارت (A6)' },
  { id: 'story', label: 'استوری (۹:۱۶)' },
];

const POSTER_MM: Record<PosterFormat, { w: number; h: number }> = {
  a4: { w: 210, h: 297 },
  a6: { w: 105, h: 148 },
  story: { w: 108, h: 192 },
};

const MM_TO_PX = 96 / 25.4;
const PRINT_PAGE_STYLE_ID = 'dk-print-page';

const asText = (value: unknown): string | null => {
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    return asText(record.name ?? record.title);
  }
  return null;
};

/** Personal offices only (type 1, active) — same filter as Nelson's filterPersonalOfficeCenters. */
const toDeskKitCenters = (centers: any[] | undefined): DeskKitCenter[] =>
  (centers ?? [])
    .filter(c => c?.id && Number(c.type_id ?? c.center_type ?? 0) === 1 && (c.status == null || Number(c.status) === 1))
    .map(c => ({
      id: String(c.id),
      name: asText(c.name) ?? asText(c.title) ?? '',
      address: asText(c.address),
      phone: asText(Array.isArray(c.tells) ? c.tells[0] : null) ?? asText(c.tell) ?? asText(c.phone),
    }));

/** The profile photo may lack CORS — inline it as a data URL; failure = monogram. */
async function inlineImageDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Best effort: embed same-origin @font-face rules as data URLs; failure = empty string. */
async function buildEmbeddedFontCss(sampleEl: HTMLElement): Promise<string> {
  try {
    const family = getComputedStyle(sampleEl).fontFamily;
    const wanted = family.split(',').map(f => f.replace(/["']/g, '').trim());
    const faces: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(rules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const ruleFamily = rule.style.getPropertyValue('font-family').replace(/["']/g, '').trim();
        if (!wanted.includes(ruleFamily)) continue;
        let css = rule.cssText;
        const src = rule.style.getPropertyValue('src');
        const urlMatch = src.match(/url\((['"]?)([^)'"]+)\1\)/);
        if (urlMatch && !urlMatch[2].startsWith('data:')) {
          const res = await fetch(urlMatch[2]);
          if (!res.ok) return '';
          const bytes = new Uint8Array(await res.arrayBuffer());
          let binary = '';
          for (let i = 0; i < bytes.length; i += 0x8000) {
            binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
          }
          css = css.replace(urlMatch[2], `data:font/woff2;base64,${btoa(binary)}`);
        }
        faces.push(css);
      }
    }
    return faces.join('\n');
  } catch {
    return '';
  }
}

const nextFrames = (count = 2) =>
  new Promise<void>(resolve => {
    let left = count;
    const step = () => (left-- <= 0 ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  });

const stopPrinting = () => {
  document.body.classList.remove('dk-printing');
  document.getElementById(PRINT_PAGE_STYLE_ID)?.remove();
};

export const DeskKitPanel = (_props: DeskKitPanelProps) => {
  const user = useUserInfoStore(state => state.info);
  const selectedCenterId = useSelectedCenterStore(state => state.selectedCenterId);
  const slug = user.provider?.slug?.trim();
  const { data: profileLink, isLoading: linkLoading } = useProfileShortLink(slug);
  const { data: expertises } = useDoctorExpertise(slug);
  const { data: medicalCodeData } = useQuery(
    ['doctorHome', 'medicalCode', slug],
    () => getDoctorMedicalCode(slug!),
    { enabled: !!slug, staleTime: Infinity },
  );
  const onlineUserCenterId = getOnlineVisitCenter(user)?.user_center_id;
  const { data: onlineInfo } = useOnlineVisitBookingInfo(slug, onlineUserCenterId ? String(onlineUserCenterId) : undefined);

  const [content, setContent] = useState<PosterContent>('booking');
  const [format, setFormat] = useState<PosterFormat>('a4');
  const [centerId, setCenterId] = useState<string | null>(null);
  const [printAll, setPrintAll] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const [renderingQr, setRenderingQr] = useState(false);
  const [fitScale, setFitScale] = useState(0.33);
  const [exporting, setExporting] = useState(false);
  const [exportPhotoUrl, setExportPhotoUrl] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const exportStageRef = useRef<HTMLDivElement>(null);

  const fullName = `${user.name ?? ''} ${user.family ?? ''}`.trim();
  const doctorName = fullName ? (fullName.startsWith('دکتر') ? fullName : `دکتر ${fullName}`) : 'دکتر';
  const specialty = useMemo(() => {
    const first = expertises?.[0];
    if (!first) return null;
    return `${first.degree?.name ?? ''} ${first.expertise?.name ?? ''}`.trim() || first.alias_title || null;
  }, [expertises]);
  const medicalCode = medicalCodeData?.medical_code || null;
  const photoUrl = user.image || null;
  const centers = useMemo(() => toDeskKitCenters(user.provider?.centers), [user.provider?.centers]);
  const onlineVisitAvailable = !!onlineInfo?.active;

  const previewCenter = useMemo(
    () => centers.find(c => c.id === (centerId ?? selectedCenterId)) ?? centers[0] ?? null,
    [centers, centerId, selectedCenterId],
  );

  // Without a registered office the poster is still built, just without office details.
  const printCenters = useMemo<Array<DeskKitCenter | null>>(() => {
    if (previewCenter) return printAll && centers.length > 0 ? centers : [previewCenter];
    return [null];
  }, [printAll, centers, previewCenter]);
  const pageCount = printCenters.length;

  // Online poster's QR goes straight to online-visit booking; missing = profile.
  const qrTarget = content === 'online' && onlineInfo?.url ? onlineInfo.url : profileLink;

  // Doctor without active online visit: the online option is not offered at all.
  const availableContents = onlineVisitAvailable ? CONTENTS : CONTENTS.filter(c => c.id === 'booking');

  useEffect(() => {
    if (!onlineVisitAvailable && content === 'online') setContent('booking');
  }, [onlineVisitAvailable, content]);

  useEffect(() => {
    if (!qrTarget) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    setRenderingQr(true);
    setQrError(false);
    QRCode.toDataURL(qrTarget, {
      width: 660,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#1d1d1f', light: '#ffffff' },
    })
      .then(url => !cancelled && setQrDataUrl(url))
      .catch(() => !cancelled && setQrError(true))
      .finally(() => !cancelled && setRenderingQr(false));
    return () => {
      cancelled = true;
    };
  }, [qrTarget]);

  // Scale is computed from the pane box (steadier than the preview list itself).
  useEffect(() => {
    const el = paneRef.current;
    if (!el) return;
    const pageW = POSTER_MM[format].w * MM_TO_PX;
    const pageH = POSTER_MM[format].h * MM_TO_PX;
    const compute = () => {
      const byW = (el.clientWidth - 32) / pageW;
      // Several pages: fit by width and let the preview scroll
      const byH = pageCount > 1 ? Infinity : (el.clientHeight - 32) / pageH;
      setFitScale(Math.min(1, Math.max(0.3, Math.min(byW, byH))));
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(el);
    return () => observer.disconnect();
  }, [format, pageCount]);

  useEffect(() => {
    // Any change to the output shows the preview from the top
    if (previewRef.current) previewRef.current.scrollTop = 0;
  }, [content, format, centerId, printAll, pageCount]);

  useEffect(() => stopPrinting, []);

  const linkText = useMemo(() => {
    if (!profileLink) return null;
    try {
      const url = new URL(profileLink);
      const firstSegment = url.pathname.split('/').filter(Boolean)[0];
      return firstSegment ? `${url.hostname}/${firstSegment}` : url.hostname;
    } catch {
      return profileLink;
    }
  }, [profileLink]);

  const missingFields = useMemo(() => {
    const items: string[] = [];
    if (!photoUrl) items.push('عکس پروفایل');
    if (printCenters.some(c => !c || !c.address)) items.push('آدرس مطب');
    if (printCenters.some(c => !c || !c.phone)) items.push('تلفن مطب');
    return items;
  }, [photoUrl, printCenters]);

  const posterReady = Boolean(qrDataUrl) && !renderingQr && !qrError;
  const loading = linkLoading || (!!qrTarget && !qrDataUrl && !qrError);
  const pageMm = POSTER_MM[format];

  const handlePrint = async () => {
    if (!qrDataUrl) return;
    if (!document.getElementById(PRINT_PAGE_STYLE_ID)) {
      const pageStyle = document.createElement('style');
      pageStyle.id = PRINT_PAGE_STYLE_ID;
      pageStyle.textContent = '@page { size: A4 portrait; margin: 0; }';
      document.head.appendChild(pageStyle);
    }
    window.addEventListener('afterprint', stopPrinting, { once: true });
    document.body.classList.add('dk-printing');
    await document.fonts.ready;
    window.print();
  };

  // Digital output: photo inlined, fonts embedded, nothing external inside the render.
  const handleShareImage = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const inlined = photoUrl ? await inlineImageDataUrl(photoUrl) : null;
      setExportPhotoUrl(inlined);
      await nextFrames(2);

      const stage = exportStageRef.current;
      const posterNode = stage?.querySelector<HTMLElement>('[data-dk-poster]');
      if (!stage || !posterNode) throw new Error('poster node missing');

      const styleTag = document.createElement('style');
      styleTag.textContent = await buildEmbeddedFontCss(posterNode);
      stage.appendChild(styleTag);
      await nextFrames(1);

      const dataUrl = await toPng(posterNode, { pixelRatio: 2, backgroundColor: '#ffffff', skipFonts: true });
      const image = new Image();
      image.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('image decode failed'));
      });

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas unavailable');
      ctx.fillStyle = '#f4f4f6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const margin = 110;
      const scale = Math.min((canvas.width - margin * 2) / image.width, (canvas.height - margin * 2) / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.save();
      ctx.shadowColor = 'rgba(29, 29, 31, 0.16)';
      ctx.shadowBlur = 48;
      ctx.shadowOffsetY = 20;
      ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      ctx.restore();

      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('export failed');

      const file = new File([blob], `paziresh24-${content}.png`, { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (shareErr) {
          // Closing the share sheet is not an error
          if ((shareErr as Error)?.name === 'AbortError') return;
          throw shareErr;
        }
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.name;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success('تصویر ذخیره شد — آمادهٔ انتشار در شبکه‌های اجتماعی');
    } catch (err) {
      const reason = err instanceof Error ? err.message : '';
      console.warn('[desk-kit] share failed', err);
      toast.error(`ساخت تصویر ناموفق بود${reason ? ` — ${reason}` : ''}`);
    } finally {
      setExporting(false);
      setExportPhotoUrl(null);
    }
  };

  const renderPoster = (center: DeskKitCenter | null, photoOverride?: string | null) => (
    <DeskKitPoster
      content={content}
      format={format}
      doctorName={doctorName}
      specialty={specialty}
      medicalCode={medicalCode}
      photoUrl={photoOverride !== undefined ? photoOverride : photoUrl}
      centerName={center?.name || null}
      address={center?.address ?? null}
      phone={center?.phone ?? null}
      qrDataUrl={qrDataUrl ?? ''}
      linkText={linkText}
    />
  );

  const pageBoxStyle = {
    width: `calc(${pageMm.w}mm * ${fitScale})`,
    height: `calc(${pageMm.h}mm * ${fitScale})`,
  };

  if (!slug) {
    return <p className="px-4 py-10 text-center text-[13px] text-red-500">لینک پروفایل در دسترس نیست.</p>;
  }

  return (
    <>
      <div className="flex flex-1 flex-col gap-3">
        <SettingsSection>
          <div ref={paneRef} className="relative" style={{ height: 'clamp(300px, 48vh, 480px)' }}>
            {qrError || (!loading && !qrTarget) ? (
              <p className="flex h-full items-center justify-center text-[13px] text-red-500">لینک پروفایل در دسترس نیست.</p>
            ) : (
              <div ref={previewRef} className="absolute inset-4 overflow-auto text-center">
                {printCenters.map((center, index) => (
                  <div
                    key={center?.id ?? `no-center-${index}`}
                    className={classNames('relative inline-block align-top', index > 0 && 'mt-4')}
                    style={pageBoxStyle}
                  >
                    {posterReady ? (
                      <div className="absolute right-0 top-0 origin-top-right" style={{ transform: `scale(${fitScale})` }}>
                        <div className="overflow-hidden rounded-[2mm] ring-1 ring-black/[0.08]">{renderPoster(center)}</div>
                      </div>
                    ) : (
                      <Skeleton w="100%" h="100%" rounded="lg" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <SettingsActionRow
            icon={Share}
            title="اشتراک‌گذاری تصویر"
            onClick={() => void handleShareImage()}
            loading={exporting}
            disabled={!posterReady}
          />
        </SettingsSection>

        {centers.length > 1 ? (
          <SettingsSection
            title="انتخاب مطب"
            footer={pageCount > 1 ? `هر مطب یک صفحهٔ جداگانه چاپ می‌شود (${pageCount} صفحه).` : undefined}
          >
            {centers.map(center => (
              <SettingsRow
                key={center.id}
                title={center.name || 'مطب'}
                subtitle={center.address || undefined}
                onClick={() => setCenterId(center.id)}
                end={
                  previewCenter?.id === center.id ? (
                    <Check size={20} strokeWidth={2.4} className="shrink-0 text-primary" aria-label="انتخاب‌شده" />
                  ) : undefined
                }
              />
            ))}
            <SettingsRow
              title={`چاپ برای همهٔ مطب‌ها (${centers.length} صفحه)`}
              onClick={() => setPrintAll(prev => !prev)}
              end={
                <span className="pointer-events-none">
                  <Switch checked={printAll} readOnly tabIndex={-1} aria-hidden />
                </span>
              }
            />
          </SettingsSection>
        ) : previewCenter?.name ? (
          <SettingsSection title="مطب">
            <SettingsRow title={previewCenter.name} subtitle={previewCenter.address || undefined} />
          </SettingsSection>
        ) : null}

        {/* One option means no choice — the section is dropped */}
        {availableContents.length > 1 && (
          <SettingsSection title="نوع خدمت">
            {availableContents.map(option => (
              <SettingsRow
                key={option.id}
                title={option.label}
                onClick={() => setContent(option.id)}
                end={<SettingsRadio checked={content === option.id} />}
              />
            ))}
          </SettingsSection>
        )}

        <SettingsSection
          title="قالب خروجی"
          footer={missingFields.length > 0 ? `برای چاپِ کامل، ${missingFields.join(' و ')} را در پروفایل تکمیل کنید.` : undefined}
        >
          {FORMATS.map(option => (
            <SettingsRow
              key={option.id}
              title={option.label}
              onClick={() => setFormat(option.id)}
              end={<SettingsRadio checked={format === option.id} />}
            />
          ))}
        </SettingsSection>

        <SettingsActionBar>
          <SettingsButton onClick={() => void handlePrint()} disabled={!posterReady}>
            <Printer size={18} aria-hidden />
            چاپ یا ذخیرهٔ PDF
          </SettingsButton>
          <p className="px-4 pt-1.5 text-[12px] leading-[18px] text-[#8a8a8a]">
            برای گرفتن فایل، در پنجرهٔ چاپ «ذخیره به‌صورت PDF» را انتخاب کنید.
          </p>
        </SettingsActionBar>
      </div>

      {/* Separate print copy straight under body so the drawer's scale/overflow can't clip it */}
      {posterReady &&
        createPortal(
          <div className="dk-print-stage">
            {printCenters.map((center, index) => (
              <div key={center?.id ?? `no-center-${index}`} className="dk-page-break">
                {renderPoster(center)}
              </div>
            ))}
          </div>,
          document.body,
        )}

      {/* Hidden export stage — mounted only while exporting, photo inlined */}
      {exporting &&
        createPortal(
          <div
            ref={exportStageRef}
            className="pointer-events-none fixed top-0 opacity-0"
            style={{ right: '-300vw', zIndex: -1 }}
            aria-hidden
          >
            {renderPoster(previewCenter, exportPhotoUrl)}
          </div>,
          document.body,
        )}
    </>
  );
};

export default DeskKitPanel;
