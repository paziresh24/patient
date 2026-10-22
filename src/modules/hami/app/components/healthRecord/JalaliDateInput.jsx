/**
 * ورودی تاریخ شمسی: روز، ماه، سال. مقدار بیرونی ISO روز است (YYYY-MM-DD) تا سرور همان را بگیرد.
 * سه فهرست ساده‌ی بومی، تا روی گوشی چرخ انتخاب خود سیستم باز شود.
 */

import { useMemo } from "react";
import { toPersianDigits } from "../../utils/persianDate";
import { cn, HR } from "./hrUi";
import { JALALI_MONTHS, jalaliMonthLength, jalaliToIso, toJalali } from "../../utils/jalali";

function parts(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return toJalali(new Date(y, m - 1, d));
}

export default function JalaliDateInput({ value, onChange, label, years = 80 }) {
  const today = useMemo(() => toJalali(new Date()), []);
  const cur = parts(value) || today;
  const yearList = useMemo(() => Array.from({ length: years }, (_, i) => today.jy + 1 - i), [today.jy, years]);
  const days = jalaliMonthLength(cur.jy, cur.jm);

  const set = (patch) => {
    const next = { ...cur, ...patch };
    next.jd = Math.min(next.jd, jalaliMonthLength(next.jy, next.jm));
    onChange(jalaliToIso(next.jy, next.jm, next.jd));
  };

  return (
    <div className={HR.date} role="group" aria-label={label}>
      <select className={cn(HR.input, HR.dateInput)} aria-label="روز" value={cur.jd} onChange={(e) => set({ jd: Number(e.target.value) })}>
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {toPersianDigits(d)}
          </option>
        ))}
      </select>
      <select className={cn(HR.input, HR.dateInput)} aria-label="ماه" value={cur.jm} onChange={(e) => set({ jm: Number(e.target.value) })}>
        {JALALI_MONTHS.map((name, i) => (
          <option key={name} value={i + 1}>
            {name}
          </option>
        ))}
      </select>
      <select className={cn(HR.input, HR.dateInput)} aria-label="سال" value={cur.jy} onChange={(e) => set({ jy: Number(e.target.value) })}>
        {yearList.map((y) => (
          <option key={y} value={y}>
            {toPersianDigits(y)}
          </option>
        ))}
      </select>
    </div>
  );
}

