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
import { showErrorToast } from "../../utils/notifications";
import { toUserMessage } from "../../utils/userMessage";
import { RecordThumb } from "./HealthRecordBits";
import { EntryIcon } from "./HealthRecordIcons";
import { useHealthRecordGallery } from "./HealthRecordGallery";
import { formatRecordDate } from "./formatRecordDate";
import MeasurementTrend from "./MeasurementTrend";
import VisitSummary from "./VisitSummary";
import "./healthRecord.css";
import "./healthRecordPage.css";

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
    <svg className="hr-share-card__spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Preview({ marker }) {
  const p = marker.preview || {};
  if (marker.item_kind === "file" && p.thumbnail_url) {
    const url = abs(p.thumbnail_url);
    return (
      <span className="hr-share-card__thumb">
        <RecordThumb item={{ url, thumbnailUrl: url, kind: p.file_kind }} />
      </span>
    );
  }
  if (marker.item_kind === "visit")
    return (
      <span className="hr-share-card__line">
        {[p.doctor_name ? `دکتر ${p.doctor_name}` : null, p.assessment].filter(Boolean).join(" · ")}
      </span>
    );
  if (marker.item_kind === "rx")
    return (
      <span className="hr-share-card__line">
        {(p.drugs || []).join("، ")}
        {p.count > (p.drugs || []).length ? ` و ${fa(p.count - p.drugs.length)} مورد دیگر` : ""}
      </span>
    );
  if (marker.item_kind === "measurement_type")
    return (
      <span className="hr-share-card__measure">
        <span>
          <span className="hr-share-card__value">{pointText(p.latest)}</span>
          <span className="hr-share-card__unit"> {MEASUREMENT[p.type]?.unit || ""}</span>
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
      <button type="button" className="hr-share-open__image" onClick={() => gallery.open([{ id: data.share_id, url }], 0)}>
        <RecordThumb item={{ url, thumbnailUrl: thumb, kind: it.file_kind }} />
      </button>
    );
  }
  if (data.kind === "visit") return <VisitSummary entry={{ id: data.share_id, date: data.date, doctorName: it.doctor_name, summary: it.summary || {} }} />;
  if (data.kind === "rx")
    return (
      <ul className="hr-share-open__list">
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
    <div className="hr-share-open__text">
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
      showErrorToast(toUserMessage(err?.message, "این مورد باز نشد."));
    } finally {
      setLoading(false);
    }
  };

  const sub = ["از پرونده‌ی سلامت", formatRecordDate(marker.item_date)].filter(Boolean).join(" · ");
  const head = (
    <>
      <span className="hr-share-card__icon">
        <EntryIcon kind={ICON[marker.item_kind] || "note"} />
      </span>
      <span className="hr-share-card__main">
        <span className="hr-share-card__title">{marker.title}</span>
        <span className="hr-share-card__sub">{sub}</span>
      </span>
    </>
  );

  return (
    <div className={`hr-share-card${revoked ? " is-revoked" : ""}`} dir="rtl">
      {canOpen ? (
        <button type="button" className="hr-share-card__hit" onClick={openItem}>
          {head}
        </button>
      ) : (
        <div className="hr-share-card__hit">{head}</div>
      )}
      {!revoked && <Preview marker={marker} />}
      {revoked && <div className="hr-share-card__faint">دیگر در دسترس نیست</div>}
      {isMine && !revoked && <div className="hr-share-card__faint">فقط همین مورد را می‌بیند</div>}
      {canOpen && (
        <AppSheetModal
          open={open}
          onClose={() => setOpen(false)}
          className="hrp-sheet"
          header={
            <div className="hrp-sheet__head">
              <div className="hrp-sheet__title">{marker.title}</div>
              <button type="button" className="hrp-icon-btn hrp-sheet__close" onClick={() => setOpen(false)} aria-label="بستن">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          }
        >
          <div className="hrs hr-share-open" dir="rtl">
            <p className="hrs-note hrs-note--top">{sub}</p>
            {loading || !data ? <p className="hrs-note">در حال باز کردن…</p> : <SharedItemBody data={data} gallery={gallery} />}
            <p className="hrs-note">بیمار فقط همین مورد را برای شما فرستاده است.</p>
          </div>
        </AppSheetModal>
      )}
      {gallery.node}
    </div>
  );
}
