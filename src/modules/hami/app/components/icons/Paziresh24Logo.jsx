import paziresh24LogoAsset from "../../assets/paziresh24-logo.webp";

// Next gives a static image import as { src, width, height }, Vite as a plain URL
const paziresh24LogoUrl = typeof paziresh24LogoAsset === "string" ? paziresh24LogoAsset : paziresh24LogoAsset?.src;

/** لوگوی رسمی پذیرش۲۴ (شش‌ضلعی بنفش) برای پیام‌های سامانه */
export default function Paziresh24Logo({ className = "", size = 22 }) {
  return (
    <img
      className={`object-contain ${className}`}
      src={paziresh24LogoUrl}
      width={size}
      height={size}
      alt="پذیرش۲۴"
      draggable={false}
    />
  );
}
