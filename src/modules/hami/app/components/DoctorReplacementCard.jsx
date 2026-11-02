/**
 * کارت «پیشنهاد جایگزینی پزشک» در چت (بازیابی گفت‌وگو). داده از parseDoctorReplacementOffer می‌آید.
 * اندازه مثل کارت‌های دیگر چت: حداکثر ۳۴۰ پیکسل، نه تمام‌عرض. هم‌شکل کارت پیشنهاد انتقال.
 */
const btnCls =
  "flex min-h-[38px] items-center justify-center rounded-xl px-3 py-1.5 text-center text-[13px] font-semibold no-underline transition-colors duration-150";

export default function DoctorReplacementCard({ offer, onActionClick }) {
  const act = (e, href) => {
    e.stopPropagation();
    onActionClick?.(e, href);
  };
  return (
    <div
      className="flex w-[min(340px,100%)] flex-col gap-2.5 rounded-2xl border border-primary/30 bg-white p-3 text-start text-slate-900 shadow-[0_2px_8px_rgba(56,97,251,0.1)]"
      role="group"
      aria-label="پیشنهاد جایگزینی پزشک"
    >
      <div className="self-start rounded-full bg-primary/[0.12] px-2.5 py-[3px] text-[11.5px] font-semibold text-primary">
        پیشنهاد پذیرش۲۴ · جایگزینی پزشک
      </div>
      {offer.reason ? <p className="m-0 text-xs leading-[1.8] text-slate-500">{offer.reason}</p> : null}
      <div className="flex items-center gap-2.5">
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-primary text-lg font-bold text-white" aria-hidden>
          {Array.from(offer.name.replace(/^(دکتر|دکترا)\s+/, ""))[0] || "؟"}
        </span>
        <div className="flex min-w-0 flex-col">
          <b className="text-sm font-bold">{offer.name}</b>
          {offer.specialty ? <span className="text-xs text-slate-500">{offer.specialty}</span> : null}
        </div>
      </div>
      {offer.time || offer.price || offer.rating ? (
        <div className="flex flex-wrap gap-1.5">
          {offer.time ? <span className="rounded-lg bg-primary/[0.09] px-[9px] py-[3px] text-xs">{offer.time}</span> : null}
          {offer.price ? <span className="rounded-lg bg-primary/[0.09] px-[9px] py-[3px] text-xs">{offer.price}</span> : null}
          {offer.rating ? <span className="rounded-lg bg-green-600/[0.14] px-[9px] py-[3px] text-xs text-green-600">{offer.rating}</span> : null}
        </div>
      ) : null}
      {offer.primary ? (
        <a
          className={`${btnCls} bg-primary text-white`}
          href={offer.primary.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => act(e, offer.primary.href)}
        >
          {offer.primary.label}
        </a>
      ) : null}
      {offer.secondary.map((a) => (
        <a
          key={a.href}
          className={`${btnCls} bg-primary/10 text-primary`}
          href={a.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => act(e, a.href)}
        >
          {a.label}
        </a>
      ))}
    </div>
  );
}
