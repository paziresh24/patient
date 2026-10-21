import Avatar from '@/common/components/atom/avatar';
import Skeleton from '@/common/components/atom/skeleton';
import { SettingsActionRow, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import useShare from '@/common/hooks/useShare';
import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { Download, Link2, Printer, Share2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useProfileShortLink } from '../../apis/profileShare';

/**
 * Profile QR (ported from Nelson ProfileQrCodeSheet): short link → QR canvas, download, copy and
 * share. Telegram's QR screen look: one card (photo, name, QR, link row) + accent action rows.
 */
export type QrCodePanelProps = { onClose: () => void; onOpenDeskKit?: () => void };

const QR_SIZE = 240;

const canvasToBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));

export const QrCodePanel = ({ onOpenDeskKit }: QrCodePanelProps) => {
  const user = useUserInfoStore(state => state.info);
  const slug = user.provider?.slug?.trim();
  const { data: profileLink, isLoading } = useProfileShortLink(slug);
  const share = useShare();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [qrError, setQrError] = useState(false);
  const [renderingQr, setRenderingQr] = useState(true);
  const [sharing, setSharing] = useState(false);

  const fullName = `${user.name ?? ''} ${user.family ?? ''}`.trim();
  const doctorName = fullName ? (fullName.startsWith('دکتر') ? fullName : `دکتر ${fullName}`) : '';
  const fileName = slug ? `paziresh24-profile-${slug}` : 'profile-qr-code';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!profileLink || !canvas) return;
    let cancelled = false;
    setRenderingQr(true);
    setQrError(false);
    QRCode.toCanvas(canvas, profileLink, { width: QR_SIZE, margin: 2, color: { dark: '#1d1d1f', light: '#ffffff' } })
      .catch(() => !cancelled && setQrError(true))
      .finally(() => !cancelled && setRenderingQr(false));
    return () => {
      cancelled = true;
    };
  }, [profileLink]);

  const handleCopyLink = async () => {
    if (!profileLink) return;
    try {
      await navigator.clipboard.writeText(profileLink);
      toast.success('لینک پروفایل کپی شد');
    } catch {
      toast.error('کپی لینک ناموفق بود');
    }
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || qrError) return;
    const blob = await canvasToBlob(canvas);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${fileName}.png`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success('QR Code دانلود شد');
  };

  // The QR image itself when the browser can share files; otherwise the link (app bridge/clipboard).
  const handleShare = async () => {
    if (!profileLink || sharing) return;
    setSharing(true);
    try {
      const canvas = canvasRef.current;
      const blob = canvas && !qrError ? await canvasToBlob(canvas) : null;
      const file = blob ? new File([blob], `${fileName}.png`, { type: 'image/png' }) : null;
      if (file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: profileLink });
          return;
        } catch (error) {
          if ((error as Error)?.name === 'AbortError') return;
        }
      }
      await share({ title: doctorName, text: doctorName, url: profileLink });
    } finally {
      setSharing(false);
    }
  };

  const loading = isLoading || !profileLink;

  if (!slug) {
    return <p className="px-4 py-10 text-center text-[13px] text-red-500">لینک پروفایل در دسترس نیست.</p>;
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <SettingsSection footer="با اسکن این کد، دیگران مستقیماً به صفحه پروفایل تخصصی شما هدایت می‌شوند.">
        <div className="flex flex-col items-center px-4 pb-4 pt-4">
          <Avatar src={user.image ?? ''} name={fullName} width={64} height={64} alt={fullName} />
          {doctorName && <p className="mt-2 text-[15px] font-medium text-[#222]">{doctorName}</p>}

          <div className="relative mt-3 flex items-center justify-center" style={{ width: QR_SIZE, height: QR_SIZE }}>
            {(loading || renderingQr) && !qrError && (
              <Skeleton w={`${QR_SIZE}px`} h={`${QR_SIZE}px`} rounded="lg" className="absolute inset-0" />
            )}
            {!loading && (
              <canvas
                ref={canvasRef}
                className={classNames('rounded-lg', (qrError || renderingQr) && 'invisible')}
                aria-label="QR Code لینک پروفایل"
              />
            )}
            {qrError && <p className="absolute text-[13px] text-red-500">خطا در ساخت QR Code</p>}
          </div>
        </div>
        {loading ? (
          <div className="flex min-h-[46px] items-center gap-4 px-4">
            <Skeleton w="21px" h="21px" rounded="full" />
            <span className="flex-1">
              <Skeleton w="11rem" h="0.875rem" rounded="md" />
            </span>
            <Skeleton w="2rem" h="0.875rem" rounded="md" />
          </div>
        ) : (
          <SettingsRow
            icon={Link2}
            title={<bdi>{profileLink}</bdi>}
            value="کپی"
            onClick={() => void handleCopyLink()}
          />
        )}
      </SettingsSection>

      <SettingsSection>
        <SettingsActionRow
          icon={Download}
          title="دانلود کد QR"
          onClick={() => void handleDownload()}
          disabled={loading || renderingQr || qrError}
        />
        <SettingsActionRow icon={Share2} title="اشتراک‌گذاری" onClick={() => void handleShare()} loading={sharing} disabled={loading} />
        {onOpenDeskKit && <SettingsActionRow icon={Printer} title="نسخهٔ چاپی برای مطب" onClick={onOpenDeskKit} />}
      </SettingsSection>
    </div>
  );
};

export default QrCodePanel;
