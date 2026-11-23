const DEFAULT_SUPPORT_URL = "/_/support/chats/";
/** the native support opens in place; a server-given outside address still opens in a new tab */
const linkTarget = (url) => (/^https?:/i.test(url) ? { target: "_blank", rel: "noopener noreferrer" } : {});

export default function OwnerRestrictionBanner({ restriction }) {
  if (!restriction?.is_restricted) {
    return null;
  }

  const supportUrl = restriction.support_url || DEFAULT_SUPPORT_URL;

  return (
    <div className="mx-3 mb-2 flex max-h-[55dvh] flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5" role="status" dir="rtl">
      <p className="m-0 text-[0.9rem] font-bold text-red-800">محدودیت دسترسی</p>
      <p className="m-0 text-[0.8125rem] leading-[1.6] text-slate-900">
        دسترسی شما به برخی امکانات سامانه به دلیل بررسی فعالیت حساب محدود شده است.
        در صورت وجود سؤال یا اعتراض، می‌توانید از طریق پشتیبانی پذیرش۲۴ با ما در ارتباط باشید.
      </p>
      <a
        href={supportUrl}
        {...linkTarget(supportUrl)}
        className="inline-flex cursor-pointer items-center justify-center self-start rounded-lg border-0 bg-red-600 px-3.5 py-2 text-[0.8125rem] font-semibold text-white no-underline transition-colors hover:bg-red-700 hover:text-white"
      >
        ارتباط با پشتیبانی پذیرش۲۴
      </a>
    </div>
  );
}

export function OwnerTrustRestrictedNotice({ supportUrl = DEFAULT_SUPPORT_URL }) {
  return (
    <div className="mx-3 mb-3 max-h-[55dvh] overflow-y-auto overscroll-contain rounded-xl border border-black/[0.08] bg-slate-50 px-4 py-3.5" dir="rtl">
      <p className="m-0 text-center text-[0.8125rem] leading-[1.6] text-slate-600">
        ارسال پیام در این گفت‌وگو محدود شده است. برای ارتباط با پشتیبانی به{" "}
        <a href={supportUrl} {...linkTarget(supportUrl)} className="font-semibold text-red-600 underline">
          پشتیبانی پذیرش۲۴
        </a>{" "}
        مراجعه فرمایید.
      </p>
    </div>
  );
}

