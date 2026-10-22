import paziresh24LogoUrl from "../../assets/paziresh24-logo.webp";

/** لوگوی رسمی پذیرش۲۴ (شش‌ضلعی بنفش) برای پیام‌های سامانه */
export default function Paziresh24Logo({ className = "", size = 22 }) {
  return (
    <img
      className={className}
      src={paziresh24LogoUrl}
      width={size}
      height={size}
      alt="پذیرش۲۴"
      draggable={false}
      style={{ objectFit: "contain" }}
    />
  );
}
