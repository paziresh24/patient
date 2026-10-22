import "./OwnerRestrictionBanner.css";

const DEFAULT_SUPPORT_URL = "https://support.paziresh24.com";

export default function OwnerRestrictionBanner({ restriction }) {
  if (!restriction?.is_restricted) {
    return null;
  }

  const supportUrl = restriction.support_url || DEFAULT_SUPPORT_URL;

  return (
    <div className="owner-restriction-banner" role="status" dir="rtl">
      <p className="owner-restriction-banner__title">محدودیت دسترسی</p>
      <p className="owner-restriction-banner__text">
        دسترسی شما به برخی امکانات سامانه به دلیل بررسی فعالیت حساب محدود شده است.
        در صورت وجود سؤال یا اعتراض، می‌توانید از طریق پشتیبانی پذیرش۲۴ با ما در ارتباط باشید.
      </p>
      <a
        href={supportUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="owner-restriction-banner__action"
      >
        ارتباط با پشتیبانی پذیرش۲۴
      </a>
    </div>
  );
}

export function OwnerTrustRestrictedNotice({ supportUrl = DEFAULT_SUPPORT_URL }) {
  return (
    <div className="owner-trust-restricted-notice" dir="rtl">
      <p>
        ارسال پیام در این گفتگو محدود شده است. برای ارتباط با پشتیبانی به{" "}
        <a href={supportUrl} target="_blank" rel="noopener noreferrer">
          پشتیبانی پذیرش۲۴ (support.paziresh24.com)
        </a>{" "}
        مراجعه فرمایید.
      </p>
    </div>
  );
}

