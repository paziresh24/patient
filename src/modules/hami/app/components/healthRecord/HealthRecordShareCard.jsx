/**
 * کارت «از پرونده‌ی سلامت» داخل گفتگو: یک مورد که بیمار برای همین پزشک فرستاده.
 * پیام خودش یک پیام عادی بیمار است. سرور روی آن health_record: { type: "item_share", ... } می‌گذارد.
 * پزشک با زدن روی کارت فقط همان یک مورد را باز می‌کند. بیمار زیر کارت می‌بیند که فقط همین دیده می‌شود.
 */

import { useState } from "react";
import AppSheetModal from "../AppSheetModal";
import { getApiUrl } from "../../api/client";
import { healthRecordMarker } from "../../api/healthRecord";
import { fetchSharedItem } from "../../api/healthRecordShare";
import { MEASUREMENT } from "../../api/healthRecordStandalone";
import { toPersianDigits } from "../../utils/persianDate";
import { toUserMessage } from "../../utils/userMessage";
import { RecordThumb } from "./HealthRecordBits";
import { EntryIcon } from "./HealthRecordIcons";
import { useHealthRecordGallery } from "./HealthRecordGallery";
import { formatRecordDate } from "./formatRecordDate";
import MeasurementTrend from "./MeasurementTrend";
import VisitSummary from "./VisitSummary";
import { cn, HR, notifyError } from "./hrUi";

const fa = (v) => toPersianDigits(String(v ?? ""));
const abs = (path) => (!path ? null : /^(https?:|data:|blob:)/.test(path) ? path : getApiUrl(path));

const ICON = { file: "photo", visit: "visit", rx: "medication", medication: "medication", measurement: "measurement", measurement_type: "measurement", condition: "condition", allergy: "condition", vaccine: "vaccine", note: "note" };

function pointValue(p) {
  return p?.systolic != null ? p.systolic : p?.value;
}
function pointText(p) {
  if (!p) return "";
  return p.systolic != null ? fa(`${p.systolic} روی ${p.diastolic}`) : fa(p.value);
}

/** نمودار خیلی کوچک روند، بدون محور. */
function Sparkline({ points }) {
  const vals = (points || []).map(pointValue).filter((v) => Number.isFinite(v));
  if (vals.length < 2) return null;
  const W = 96;
  const H = 28;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const d = vals.map((v, i) => `${i ? "L" : "M"}${((i / (vals.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 3 - ((v - min) / span) * (H - 6)).toFixed(1)}`).join(" ");
  return (
    <svg className={HR.shareSpark} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Preview({ marker }) {
  const p = marker.preview || {};
  if (marker.item_kind === "file" && p.thumbnail_url) {
    const url = abs(p.thumbnail_url);
    return (
      <span className={HR.shareThumb}>
        <RecordThumb item={{ url, thumbnailUrl: url, kind: p.file_kind }} />
      </span>
    );
  }
  if (marker.item_kind === "visit")
    return (
      <span className={HR.shareLine}>
        {[p.doctor_name ? `دکتر ${p.doctor_name}` : null, p.assessment].filter(Boolean).join(" · ")}
      </span>
    );
  if (marker.item_kind === "rx")
    return (
      <span className={HR.shareLine}>
        {(p.drugs || []).join("، ")}
        {p.count > (p.drugs || []).length ? ` و ${fa(p.count - p.drugs.length)} مورد دیگر` : ""}
      </span>
    );
  if (marker.item_kind === "measurement_type")
    return (
      <span className={HR.shareMeasure}>
        <span>
          <span className={HR.shareValue}>{pointText(p.latest)}</span>
          <span className={HR.shareUnit}> {MEASUREMENT[p.type]?.unit || ""}</span>
        </span>
        <Sparkline points={p.points} />
      </span>
    );
  return null;
}

/** آنچه پزشک بعد از زدن روی کارت می‌بیند. */
function SharedItemBody({ data, gallery }) {
  const it = data?.item || {};
  if (data.kind === "file") {
    const url = abs(it.download_url);
    const thumb = abs(it.thumbnail_url) || url;
    return (
      <button type="button" className={HR.shareOpenImage} onClick={() => gallery.open([{ id: data.share_id, url }], 0)}>
        <RecordThumb item={{ url, thumbnailUrl: thumb, kind: it.file_kind }} />
      </button>
    );
  }
  if (data.kind === "visit") return <VisitSummary entry={{ id: data.share_id, date: data.date, doctorName: it.doctor_name, summary: it.summary || {} }} />;
  if (data.kind === "rx")
    return (
      <ul className={HR.shareOpenList}>
        {(it.drugs || []).map((d, i) => (
          <li key={i}>{d}</li>
        ))}
      </ul>
    );
  if (data.kind === "measurement_type") {
    const entries = (it.readings || []).map((r, i) => ({ id: i, record_date: r.date, data: { type: it.type, ...r } }));
    return <MeasurementTrend entries={entries} />;
  }
  const d = it.data || {};
  const lines = [
    d.dose && fa(d.dose),
    d.frequency,
    d.type && MEASUREMENT[d.type] ? `${MEASUREMENT[d.type].label}: ${d.systolic != null ? fa(`${d.systolic} روی ${d.diastolic}`) : fa(d.value)}` : null,
    d.note,
    d.text,
    d.status === "resolved" ? "خوب شده" : null,
  ].filter(Boolean);
  return (
    <div className={HR.shareOpenText}>
      {lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </div>
  );
}

/**
 * @param {{ message, isMine: boolean, ticketId }} props
 */
export default function HealthRecordShareCard({ message, isMine, ticketId, initialOpenData = null }) {
  const marker = healthRecordMarker(message);
  const [open, setOpen] = useState(Boolean(initialOpenData));
  const [data, setData] = useState(initialOpenData);
  const [loading, setLoading] = useState(false);
  const gallery = useHealthRecordGallery();
  if (!marker) return null;

  const revoked = Boolean(marker.revoked);
  const canOpen = !isMine && !revoked;
  const openItem = async () => {
    if (!canOpen || loading) return;
    setOpen(true);
    if (data) return;
    setLoading(true);
    try {
      setData(await fetchSharedItem(ticketId ?? message.ticket_id, marker.share_id));
    } catch (err) {
      setOpen(false);
      notifyError(toUserMessage(err?.message, "این مورد باز نشد."));
    } finally {
      setLoading(false);
    }
  };

  const sub = ["از پرونده‌ی سلامت", formatRecordDate(marker.item_date)].filter(Boolean).join(" · ");
  const head = (
    <>
      <span className={cn(HR.shareIcon, revoked && HR.shareIconRevoked)}>
        <EntryIcon kind={ICON[marker.item_kind] || "note"} />
      </span>
      <span className={HR.shareMain}>
        <span className={HR.shareTitle}>{marker.title}</span>
        <span className={HR.shareSub}>{sub}</span>
      </span>
    </>
  );

  return (
    <div className={HR.shareCard} dir="rtl">
      {canOpen ? (
        <button type="button" className={HR.shareHit} onClick={openItem}>
          {head}
        </button>
      ) : (
        <div className={HR.shareHit}>{head}</div>
      )}
      {!revoked && <Preview marker={marker} />}
      {revoked && <div className={HR.shareFaint}>دیگر در دسترس نیست</div>}
      {isMine && !revoked && <div className={HR.shareFaint}>فقط همین مورد را می‌بیند</div>}
      {canOpen && (
        <AppSheetModal
          open={open}
          onClose={() => setOpen(false)}
          className={HR.sheet}
          header={
            <div className={HR.sheetHead}>
              <div className={HR.sheetTitle}>{marker.title}</div>
              <button type="button" className={HR.iconBtn} onClick={() => setOpen(false)} aria-label="بستن">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          }
        >
          <div className={HR.hrs} dir="rtl">
            <p className={cn(HR.hrsNote, HR.hrsNoteTop)}>{sub}</p>
            {loading || !data ? <p className={HR.hrsNote}>در حال باز کردن…</p> : <SharedItemBody data={data} gallery={gallery} />}
            <p className={HR.hrsNote}>بیمار فقط همین مورد را برای شما فرستاده است.</p>
          </div>
        </AppSheetModal>
      )}
      {gallery.node}
    </div>
  );
}
