/* eslint-disable react/no-unknown-property */
// آیکون‌های SVG فیلتر موبایل (برگرفته از شیت مرجع طراحی). پالت: #0B3B60 سرمه‌ای، #0E7490 آبی، #14B8A6 نعنایی.
export interface RefIconProps {
  size?: number;
  className?: string;
}

// ۱. آیکون «پزشک آقا» (موی سرمه‌ای، روپوش سفید، پیراهن و کراوات تیل، گوشی پزشکی)
export const RefIconMaleDoctor = ({ size = 38, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M12 56c0-10.5 7.5-17 20-17s20 6.5 20 17v2H12v-2Z"
      fill="#F8FAFC"
      stroke="#CBD5E1"
      strokeWidth="1.8"
    />
    <path
      d="M12 56c0-9 6-15.2 15-16.6L32 52l5-12.6c9 1.4 15 7.6 15 16.6v2H12v-2Z"
      fill="#EFF6FF"
      fillOpacity="0.7"
    />
    <path d="M25 39.5 32 54l7-14.5H25Z" fill="#0E7490" />
    <path d="M30.5 42h3l1 9.5L32 55l-2.5-3.5 1-9.5Z" fill="#0B3B60" />
    <path
      d="M24 39.5 20.5 49l6.5 2.5L32 54M40 39.5 43.5 49 37 51.5 32 54"
      stroke="#94A3B8"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x="27.5" y="31" width="9" height="9" rx="3" fill="#EBB89B" />
    <circle cx="20.5" cy="24.5" r="2.6" fill="#F5D0B5" />
    <circle cx="43.5" cy="24.5" r="2.6" fill="#F5D0B5" />
    <path
      d="M21.5 21c0-6.2 4.7-10.5 10.5-10.5S42.5 14.8 42.5 21v4.2c0 6-4.7 10.8-10.5 10.8S21.5 31.2 21.5 25.2V21Z"
      fill="#F5D0B5"
    />
    <path
      d="M20.2 22.5c-.4-7.5 4.2-13.5 12.2-13.5 6.8 0 11.4 4.8 11.2 13-.6-2.5-2.1-4.8-4.5-5.6-2.6 1.8-6.8 2.8-11.6 2.4-2.8-.2-5.2 1.2-6.2 3.9l-1.1-.2Z"
      fill="#0B3B60"
    />
    <path
      d="M23.5 39.5c-1.8 3.2-2.5 7.5-2 11.5M40.5 39.5c1.8 3.2 2.5 7.5 2 11.5"
      stroke="#0B3B60"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <circle
      cx="42.2"
      cy="52.5"
      r="3.2"
      fill="#FFFFFF"
      stroke="#0B3B60"
      strokeWidth="2.3"
    />
    <path
      d="M19 52.8a2.8 2.8 0 1 0 5.4 0"
      stroke="#0B3B60"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

// ۲. آیکون «پزشک خانم» (مقنعه سرمه‌ای، روپوش سفید و گوشی پزشکی)
export const RefIconFemaleDoctor = ({ size = 38, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M13 56c0-10 7.2-16.2 19-16.2S51 46 51 56v2H13v-2Z"
      fill="#F8FAFC"
      stroke="#CBD5E1"
      strokeWidth="1.8"
    />
    <path
      d="M13 56c0-8.8 5.8-14.5 14.5-15.8L32 53l4.5-12.8C45.2 41.5 51 47.2 51 56v2H13v-2Z"
      fill="#EFF6FF"
      fillOpacity="0.75"
    />
    <path
      d="M19.5 36.5C19.5 22 23 10 32 10s12.5 12 12.5 26.5c0 4.5-4.8 9.2-12.5 11.8-7.7-2.6-12.5-7.3-12.5-11.8Z"
      fill="#0B3B60"
    />
    <path
      d="M23 36c2.5 3.5 5.5 5.2 9 5.2s6.5-1.7 9-5.2"
      stroke="#154E7A"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <ellipse cx="32" cy="24.5" rx="8.2" ry="9.5" fill="#F5D0B5" />
    <path
      d="M23.8 22.5c1.8-4.5 4.8-6.8 8.2-6.8s6.4 2.3 8.2 6.8c-2.4-2.1-5.2-3.2-8.2-3.2s-5.8 1.1-8.2 3.2Z"
      fill="#154E7A"
    />
    <circle cx="29" cy="24" r="0.95" fill="#0B3B60" />
    <circle cx="35" cy="24" r="0.95" fill="#0B3B60" />
    <path
      d="M30.2 28.5c1 .8 2.6.8 3.6 0"
      stroke="#D98A6C"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <path
      d="M23.5 43c-1.2 2.8-1.6 6-1.4 9M40.5 43c1.2 2.8 1.6 6 1.4 9"
      stroke="#0B3B60"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <circle
      cx="41.8"
      cy="53"
      r="3"
      fill="#FFFFFF"
      stroke="#0B3B60"
      strokeWidth="2.2"
    />
    <path
      d="M19.6 53a2.6 2.6 0 1 0 5 0"
      stroke="#0B3B60"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

// ۳. آیکون «همه جنسیت‌ها» (۳ آدمک لایه‌ای سرمه‌ای، تیل و نعنایی)
export const RefIconAllGenders = ({ size = 38, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <circle cx="46.5" cy="25.5" r="5.5" fill="#14B8A6" />
    <path
      d="M38.5 47.5c0-5.2 3.8-9 8.8-9 4.8 0 8.2 3.8 8.2 9v1.5H38.5v-1.5Z"
      fill="#14B8A6"
    />
    <circle cx="18.5" cy="24" r="6" fill="#0B3B60" />
    <path
      d="M9.5 47.5c0-5.8 4.2-10 9.8-10 5.2 0 9.2 4.2 9.2 10v1.5H9.5v-1.5Z"
      fill="#0B3B60"
    />
    <circle
      cx="32.5"
      cy="20.5"
      r="7.8"
      fill="#0E7490"
      stroke="#FFFFFF"
      strokeWidth="2"
    />
    <path
      d="M19.5 49c0-7.5 5.6-13 13-13s13 5.5 13 13v2H19.5v-2Z"
      fill="#0E7490"
      stroke="#FFFFFF"
      strokeWidth="2"
    />
  </svg>
);

// ۴. آیکون «پزشک / گوشی پزشکی»
export const RefIconStethoscope = ({ size = 32, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M18 14v11c0 7.7 5.6 14 12.5 14S43 32.7 43 25V14"
      stroke="#0B3B60"
      strokeWidth="4.2"
      strokeLinecap="round"
    />
    <circle cx="21" cy="13.5" r="2.8" fill="#0B3B60" />
    <circle cx="40" cy="13.5" r="2.8" fill="#0B3B60" />
    <path
      d="M30.5 39v5.5c0 6.4 4.9 11.5 11 11.5s11-5.1 11-11.5V36"
      stroke="#0E7490"
      strokeWidth="4.2"
      strokeLinecap="round"
    />
    <circle
      cx="52.5"
      cy="32"
      r="5.5"
      fill="#FFFFFF"
      stroke="#0B3B60"
      strokeWidth="4"
    />
  </svg>
);

// ۵. آیکون «درمانگاه / مطب»
export const RefIconClinic = ({ size = 32, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M14 28.5 32 14l18 14.5v20.5a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V28.5Z"
      fill="#E0F7FA"
      stroke="#14B8A6"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    <path
      d="M9.5 30.5 32 12l22.5 18.5"
      stroke="#0E7490"
      strokeWidth="4.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M43 15.5h5v7"
      stroke="#0E7490"
      strokeWidth="3.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M32 29v12M26 35h12"
      stroke="#0B3B60"
      strokeWidth="4.2"
      strokeLinecap="round"
    />
  </svg>
);

// ۶. آیکون «بیمارستان»
export const RefIconHospital = ({ size = 32, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <rect x="10" y="25" width="12" height="26" rx="2" fill="#BFDDF3" />
    <rect x="42" y="25" width="12" height="26" rx="2" fill="#BFDDF3" />
    <rect x="21" y="19" width="22" height="32" rx="2.5" fill="#DCEBFA" />
    <rect x="25" y="12" width="14" height="13" rx="2.5" fill="#0B3B60" />
    <path
      d="M32 15.2v6.6M28.7 18.5h6.6"
      stroke="#FFFFFF"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <rect x="14" y="30" width="4" height="4.5" rx="1" fill="#6495B8" />
    <rect x="14" y="38" width="4" height="4.5" rx="1" fill="#6495B8" />
    <rect x="46" y="30" width="4" height="4.5" rx="1" fill="#6495B8" />
    <rect x="46" y="38" width="4" height="4.5" rx="1" fill="#6495B8" />
    <rect x="26.5" y="38" width="5" height="13" rx="1" fill="#0B3B60" />
    <rect x="32.5" y="38" width="5" height="13" rx="1" fill="#0B3B60" />
    <path
      d="M7 51.5h50"
      stroke="#0B3B60"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);

// ۸. آیکون «مشاوره آنلاین / ویزیت آنلاین»
export const RefIconOnlineConsult = ({ size = 28, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <rect
      x="13"
      y="14"
      width="38"
      height="26"
      rx="3.5"
      fill="#FFFFFF"
      stroke="#0B3B60"
      strokeWidth="3.5"
    />
    <path d="M8 44.5h48l-3 5H11l-3-5Z" fill="#0B3B60" />
    <path
      d="M23.5 24.5c4.8-4.2 12.2-4.2 17 0"
      stroke="#14B8A6"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path
      d="M26.8 28.8c3-2.6 7.4-2.6 10.4 0"
      stroke="#14B8A6"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <circle cx="32" cy="33" r="2.4" fill="#0E7490" />
  </svg>
);

// ۹. آیکون «مشاوره حضوری / نوبت حضوری»
export const RefIconInPersonConsult = ({ size = 28, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <circle cx="43" cy="22" r="6.8" fill="#14B8A6" />
    <path
      d="M32 47c0-6.8 5-12 11.5-12S55 40.2 55 47v2H32v-2Z"
      fill="#14B8A6"
    />
    <circle
      cx="24"
      cy="20"
      r="8.2"
      fill="#0B3B60"
      stroke="#FFFFFF"
      strokeWidth="2"
    />
    <path
      d="M9.5 48c0-8.2 6.2-14.5 14.5-14.5S38.5 39.8 38.5 48v2h-29v-2Z"
      fill="#0B3B60"
      stroke="#FFFFFF"
      strokeWidth="2"
    />
  </svg>
);

// ۱۰. آیکون «همه خدمات» (ترکیب حضوری و آنلاین)
export const RefIconAllServices = ({ size = 28, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <rect x="10" y="12" width="20" height="20" rx="5" fill="#0B3B60" />
    <rect x="34" y="12" width="20" height="20" rx="5" fill="#14B8A6" />
    <rect x="10" y="36" width="20" height="20" rx="5" fill="#0E7490" />
    <rect
      x="34"
      y="36"
      width="20"
      height="20"
      rx="5"
      fill="#E0F2FE"
      stroke="#0E7490"
      strokeWidth="3"
    />
  </svg>
);

export const RefIconResetFilters = ({ size = 15, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 32 32"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M7.5 13A9.5 9.5 0 0 1 24 9.5L26 12M24.5 19A9.5 9.5 0 0 1 8 22.5L6 20"
      stroke="#14B8A6"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M26 6.5V12h-5.5M6 25.5V20h5.5"
      stroke="#0E7490"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// ۷. آیکون «مرکز درمانی و کلینیک‌ها»
export const RefIconMedicalCenter = ({ size = 32, className = '' }: RefIconProps) => (
  <svg
    width={size}
    height={size}
    style={{ width: size, height: size }}
    viewBox="0 0 64 64"
    fill="none"
    className={`shrink-0 ${className}`}
  >
    <rect x="14" y="25" width="9" height="26" rx="1.5" fill="#BCE3E8" />
    <rect x="41" y="25" width="9" height="26" rx="1.5" fill="#BCE3E8" />
    <path d="M25 14h14v5h4v32H21V19h4v-5Z" fill="#14B8A6" />
    <path
      d="M32 20.5v7M28.5 24h7"
      stroke="#FFFFFF"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <rect x="28.5" y="39" width="7" height="12" rx="1" fill="#0B3B60" />
    <ellipse cx="12" cy="41" rx="4.5" ry="6" fill="#0E7490" />
    <path d="M12 45v6" stroke="#0B3B60" strokeWidth="2.2" />
    <ellipse cx="52" cy="41" rx="4.5" ry="6" fill="#14B8A6" />
    <path d="M52 45v6" stroke="#0B3B60" strokeWidth="2.2" />
    <path
      d="M7 51.5h50"
      stroke="#0B3B60"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);
