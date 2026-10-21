import classNames from '@/common/utils/classNames';
import { useEffect, useState } from 'react';
import styles from './DeskKitPoster.module.css';

export type PosterContent = 'booking' | 'online';
export type PosterFormat = 'a4' | 'a6' | 'story';

type DeskKitPosterProps = {
  content: PosterContent;
  format: PosterFormat;
  doctorName: string;
  specialty: string | null;
  medicalCode: string | null;
  photoUrl: string | null;
  centerName: string | null;
  address: string | null;
  phone: string | null;
  qrDataUrl: string;
  linkText: string | null;
};

/** Printable poster/card/story (ported from Nelson DeskKitPoster). `data-dk-poster` = export target. */
export /** The page font draws ASCII digits as Persian ones; URLs and the brand name stay Latin on the printed poster. */
const LATIN_FONT = { fontFamily: "Roboto, system-ui, 'Segoe UI', sans-serif" } as const;

const DeskKitPoster = ({
  content,
  format,
  doctorName,
  specialty,
  medicalCode,
  photoUrl,
  centerName,
  address,
  phone,
  qrDataUrl,
  linkText,
}: DeskKitPosterProps) => {
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
  }, [photoUrl]);

  const monogram =
    doctorName
      .replace(/^دکتر\s*/, '')
      .trim()
      .charAt(0) || 'د';

  return (
    <div data-dk-poster="" className={classNames(styles.poster, styles[format], format !== 'a4' && styles.compact)} dir="rtl">
      <header className={styles.header}>
        {photoUrl && !photoFailed ? (
          <img className={styles.photo} src={photoUrl} alt="" onError={() => setPhotoFailed(true)} />
        ) : (
          <div className={styles.monogram}>{monogram}</div>
        )}
        <div className={styles.id}>
          <h1 className={styles.name}>{doctorName}</h1>
          {specialty ? <p className={styles.specialty}>{specialty}</p> : null}
          {format === 'a4' && medicalCode ? <p className={styles.medicalCode}>نظام پزشکی: {medicalCode}</p> : null}
        </div>
      </header>

      <div className={styles.hero}>
        {content === 'online' ? (
          <>
            <p className={styles.onlineBadge}>نوبت‌دهی و ویزیت آنلاین</p>
            <p className={styles.onlineSub}>دسترسی سریع و بدون نیاز به مراجعه حضوری</p>
          </>
        ) : null}
        <div className={styles.qrFrame}>
          <img className={styles.qrImg} src={qrDataUrl} alt="" />
        </div>
        <p className={styles.qrCaption}>
          {content === 'online' ? 'برای دریافت نوبت ویزیت آنلاین، کد را اسکن کنید' : 'برای دریافت نوبت حضوری، کد را اسکن کنید'}
        </p>
        {content === 'booking' && linkText ? (
          <p className={styles.qrLink}>
            <bdi style={LATIN_FONT}>{linkText}</bdi>
          </p>
        ) : null}
      </div>

      <footer className={styles.footer}>
        {centerName ? <p className={styles.center}>{centerName}</p> : null}
        {address ? <p className={styles.address}>{address}</p> : null}
        {phone ? (
          <p className={styles.phone}>
            <bdi>{phone}</bdi>
          </p>
        ) : null}
        <p className={styles.brand}>
          <bdi style={LATIN_FONT}>
            <span className={styles.brandDot} aria-hidden="true" />
            paziresh24
          </bdi>
        </p>
      </footer>
    </div>
  );
};

export default DeskKitPoster;
