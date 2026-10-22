/** نمودار روند فشار، قند یا وزن. فقط با داده‌ی خود بیمار، بدون کتابخانه. اندازه‌اش با ظرف عوض می‌شود. */

import { useEffect, useMemo, useRef, useState } from "react";
import { toPersianDigits } from "../../utils/persianDate";
import { MEASUREMENT } from "../../api/healthRecordStandalone";
import { formatRecordDate, formatShortDate } from "./formatRecordDate";

const H = 168;
const PAD = { top: 14, bottom: 26, right: 40, left: 18 };

function series(entries, type) {
  return entries
    .filter((e) => e.data?.type === type)
    .map((e) => ({ t: new Date(e.record_date).getTime(), d: e.data }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t)
    .slice(-20);
}

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const valueText = (bp, d) => toPersianDigits(bp ? `${d.systolic} روی ${d.diastolic}` : `${d.value}`);

export default function MeasurementTrend({ entries, compact = false }) {
  const types = Object.keys(MEASUREMENT).filter((t) => entries.some((e) => e.data?.type === t));
  const [type, setType] = useState(types[0]);
  const [hover, setHover] = useState(null);
  const [ref, W] = useWidth();
  const active = types.includes(type) ? type : types[0];
  const points = useMemo(() => series(entries, active), [entries, active]);
  if (!active || points.length === 0) return null;

  const bp = active === "blood_pressure";
  const values = bp ? points.flatMap((p) => [p.d.systolic, p.d.diastolic]) : points.map((p) => p.d.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const spread = rawMax - rawMin || Math.max(1, rawMax * 0.1);
  const min = Math.floor(rawMin - spread * 0.15);
  const max = Math.ceil(rawMax + spread * 0.15);
  // تاریخ‌ها از راست به چپ: قدیمی‌ترین سمت راست، مثل خواندن فارسی.
  const x = (i) => (points.length === 1 ? (W - PAD.right + PAD.left) / 2 : W - PAD.right - (i * (W - PAD.right - PAD.left)) / (points.length - 1));
  const y = (v) => H - PAD.bottom - ((v - min) * (H - PAD.top - PAD.bottom)) / (max - min || 1);
  const line = (pick) => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(pick(p)).toFixed(1)}`).join(" ");
  const ticks = [min, Math.round((min + max) / 2), max];
  const xLabels = points.length === 1 ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  const last = points[points.length - 1];
  const shown = hover != null ? points[hover] : last;

  return (
    <div className="hrp-trend">
      <div className="hrp-trend__head">
        <span className="hrp-trend__title">{compact ? `روند ${MEASUREMENT[active].label}` : MEASUREMENT[active].label}</span>
        <span className="hrp-trend__value">
          <b>{valueText(bp, shown.d)}</b>
          <span className="hrp-row__meta"> · {formatRecordDate(shown.t)}</span>
        </span>
      </div>
      {types.length > 1 && (
        <div className="hrp-chips hrp-chips--small">
          {types.map((t) => (
            <button key={t} type="button" className={`hrp-chip${active === t ? " is-on" : ""}`} onClick={() => { setType(t); setHover(null); }}>
              {MEASUREMENT[t].label}
            </button>
          ))}
        </div>
      )}
      <div ref={ref} className="hrp-trend__plot">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="hrp-trend__svg" role="img" aria-label={`نمودار ${MEASUREMENT[active].label}`} onMouseLeave={() => setHover(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.left - 6} x2={W - PAD.right + 6} y1={y(v)} y2={y(v)} className="hrp-trend__grid" />
              <text x={W - 2} y={y(v) + 4} className="hrp-trend__tick" textAnchor="end">
                {toPersianDigits(v)}
              </text>
            </g>
          ))}
          {xLabels.map((i) => (
            <text key={i} x={x(i)} y={H - 6} className="hrp-trend__tick" textAnchor={points.length === 1 ? "middle" : i === 0 ? "end" : i === points.length - 1 ? "start" : "middle"}>
              {formatShortDate(points[i].t)}
            </text>
          ))}
          {bp ? (
            <>
              <path d={line((p) => p.d.systolic)} className="hrp-trend__line" />
              <path d={line((p) => p.d.diastolic)} className="hrp-trend__line hrp-trend__line--2" />
            </>
          ) : (
            <path d={line((p) => p.d.value)} className="hrp-trend__line" />
          )}
          {points.map((p, i) => (
            <g key={p.t + i}>
              <circle cx={x(i)} cy={y(bp ? p.d.systolic : p.d.value)} r={hover === i ? 5 : 3.5} className="hrp-trend__dot" />
              {bp && <circle cx={x(i)} cy={y(p.d.diastolic)} r={hover === i ? 5 : 3.5} className="hrp-trend__dot hrp-trend__dot--2" />}
              <rect
                x={x(i) - 16}
                y={0}
                width={32}
                height={H}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              >
                <title>{`${valueText(bp, p.d)} · ${formatRecordDate(p.t)}`}</title>
              </rect>
            </g>
          ))}
        </svg>
      </div>
      {bp && (
        <div className="hrp-trend__legend">
          <span className="hrp-trend__key" /> بالا
          <span className="hrp-trend__key hrp-trend__key--2" /> پایین
        </div>
      )}
    </div>
  );
}
