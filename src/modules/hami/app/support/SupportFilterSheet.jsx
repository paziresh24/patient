/** The list's filter button and its sheet (keyword, status, period), in the messenger's own look. */
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import { EMPTY_SUPPORT_FILTERS, SUPPORT_PERIOD_OPTIONS, SUPPORT_STATUS_OPTIONS, countSupportFilters } from "./supportFilters";

const CHIP = "cursor-pointer rounded-full border px-3.5 py-1.5 text-[13.5px] transition active:scale-[0.97]";
const chipTone = (on) => (on ? "border-primary bg-primary/10 font-medium text-primary" : "border-slate-200 bg-white text-slate-700");

export default function SupportFilterSheet({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || EMPTY_SUPPORT_FILTERS);
  const count = countSupportFilters(value);

  const openSheet = () => {
    setDraft(value || EMPTY_SUPPORT_FILTERS);
    setOpen(true);
  };
  const toggleStatus = (id) =>
    setDraft((d) => ({ ...d, statuses: d.statuses.includes(id) ? d.statuses.filter((s) => s !== id) : [...d.statuses, id] }));

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        aria-label={count ? `فیلترها (${count})` : "فیلترها"}
        title="فیلترها"
        className={classNames(
          "relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent active:bg-slate-100",
          count ? "text-primary" : "text-slate-700"
        )}
      >
        <SlidersHorizontal size={22} strokeWidth={1.8} aria-hidden />
        {count > 0 && (
          <span className="absolute end-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
            {count.toLocaleString("fa-IR")}
          </span>
        )}
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} name="support-filters" title="فیلترها">
        <label htmlFor="support-filter-keyword" className="mb-1.5 block text-[13px] font-semibold text-slate-700">
          جستجو
        </label>
        <input
          id="support-filter-keyword"
          type="search"
          value={draft.keyword}
          onChange={(e) => setDraft((d) => ({ ...d, keyword: e.target.value }))}
          placeholder="کلمه کلیدی در عنوان..."
          className="box-border h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary"
        />
        <p className="mb-2 mt-4 text-[13px] font-semibold text-slate-700">وضعیت درخواست</p>
        <div className="flex flex-wrap gap-2">
          {SUPPORT_STATUS_OPTIONS.map((o) => (
            <button key={o.id} type="button" aria-pressed={draft.statuses.includes(o.id)} onClick={() => toggleStatus(o.id)} className={classNames(CHIP, chipTone(draft.statuses.includes(o.id)))}>
              {o.label}
            </button>
          ))}
        </div>
        <p className="mb-2 mt-4 text-[13px] font-semibold text-slate-700">بازه زمانی</p>
        <div className="flex flex-wrap gap-2">
          {SUPPORT_PERIOD_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={draft.period === o.id}
              onClick={() => setDraft((d) => ({ ...d, period: d.period === o.id ? null : o.id }))}
              className={classNames(CHIP, chipTone(draft.period === o.id))}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="mt-5 flex gap-3">
          <Button
            className="flex-1"
            onClick={() => {
              onChange({ ...draft, keyword: draft.keyword.trim() });
              setOpen(false);
            }}
          >
            اعمال
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            disabled={!countSupportFilters(draft) && !count}
            onClick={() => {
              onChange(EMPTY_SUPPORT_FILTERS);
              setOpen(false);
            }}
          >
            حذف فیلترها
          </Button>
        </div>
      </Modal>
    </>
  );
}
