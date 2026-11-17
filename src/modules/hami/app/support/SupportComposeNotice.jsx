/**
 * Where the message bar would be, when the owner cannot write: the same card the messenger uses for a closed
 * request (icon, a short title, the reason), with the support site's wording.
 */
import LockIcon from "../icons/LockIcon";
import { SUPPORT_NOTICE } from "./composeState";

const TITLES = {
  viewer: "فقط مشاهده",
  cannotReopen: "امکان بازگشایی ندارد",
  oldClosed: "گفتگوی قدیمی",
};

export default function SupportComposeNotice({ kind }) {
  return (
    <div className="px-2.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))] pt-1">
      <div className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-start shadow-[0_1px_4px_rgba(0,0,0,0.08)]" role="status">
        <div className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 [&_svg]:h-6 [&_svg]:w-6" aria-hidden="true">
          <LockIcon />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="m-0 text-sm font-semibold leading-[1.4] text-slate-800">{TITLES[kind]}</p>
          <p className="m-0 text-[13px] leading-[1.65] text-slate-500">{SUPPORT_NOTICE[kind]}</p>
        </div>
      </div>
    </div>
  );
}
