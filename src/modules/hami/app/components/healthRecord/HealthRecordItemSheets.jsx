/**
 * کارهای یک مورد پرونده: «فرستادن برای پزشک»، و پشت «بیشتر…» پنهان کردن، پس گرفتن، جابه‌جا و حذف.
 * item = { ref, title, sub } — ref همان نشانی کوتاه سرور است (api/healthRecordShare.js).
 * سرور خودش مورد و گفتگو را می‌سنجد. این‌جا فقط انتخاب ساخته می‌شود.
 */

import { useEffect, useMemo, useState } from "react";
import AppSheetModal from "../AppSheetModal";
import { fetchShareTargets, setItemVisibility, shareItem } from "../../api/healthRecordShare";
import { showErrorToast, showSuccessToast } from "../../utils/notifications";
import { toUserMessage } from "../../utils/userMessage";
import { getAvatarColorForUser, getAvatarInitials } from "../UserAvatar";
import { formatRecordDate } from "./formatRecordDate";
import "./healthRecordPage.css";

export const EyeOffIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3 3.9M6.6 6.6A16.7 16.7 0 0 0 2.5 12S6 19 12 19a9.8 9.8 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

const MoreIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <circle cx="12" cy="5" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="12" cy="19" r="1.8" />
  </svg>
);

const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

/** دکمه‌ی «⋮» کنار هر مورد. */
export function ItemMenuButton({ onClick }) {
  return (
    <button type="button" className="hrp-icon-btn hrp-item-menu" aria-label="کارهای این مورد" onClick={onClick}>
      <MoreIcon />
    </button>
  );
}

/** نشان کوچک «از همه‌ی پزشک‌ها پنهان است» در پرونده‌ی خود بیمار. */
export function HiddenMark() {
  return (
    <span className="hrp-hidden-mark" title="از پزشک‌ها پنهان است" aria-label="از پزشک‌ها پنهان است">
      <EyeOffIcon size={14} />
    </span>
  );
}

function SheetHead({ title, onClose }) {
  return (
    <div className="hrp-sheet__head">
      <div className="hrp-sheet__title">{title}</div>
      <button type="button" className="hrp-icon-btn hrp-sheet__close" onClick={onClose} aria-label="بستن">
        <CloseIcon />
      </button>
    </div>
  );
}

const doctorLabel = (name) => (name ? `دکتر ${name}` : "پزشک");

/**
 * فهرست کارهای یک مورد: یک کار اصلی («فرستادن برای پزشک») و بقیه پشت «بیشتر…».
 * shares: فرستاده‌های فعال همین مورد. onMove/onDelete فقط وقتی آن کار برای این مورد معنی دارد.
 */
export function ItemActionsSheet({ open, item, shares = [], onClose, onSend, onHide, onRevokeShare, onMove, onDelete }) {
  const [more, setMore] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMore(!onSend);
  }
  const row = (key, title, onClick, danger = false) => (
    <li key={key}>
      <button type="button" className="hrp-row hrp-row--button" onClick={onClick}>
        <span className="hrp-row__main">
          <span className={`hrp-row__title${danger ? " hrp-danger-text" : ""}`}>{title}</span>
        </span>
      </button>
    </li>
  );
  return (
    <AppSheetModal open={open} onClose={onClose} className="hrp-sheet" header={<SheetHead title={item?.title || "این مورد"} onClose={onClose} />}>
      <ul className="hrp-group hrp-group--sheet">
        {onSend && row("send", "فرستادن برای پزشک", onSend)}
        {!more && row("more", "بیشتر…", () => setMore(true))}
        {more && onSend && row("hide", "پنهان از پزشک‌ها", onHide)}
        {more && shares.map((s) => row(`s${s.id}`, `دیگر نشان نده به ${doctorLabel(s.grantee_name)}`, () => onRevokeShare?.(s)))}
        {more && onMove && row("move", "جابه‌جا", onMove)}
        {more && onDelete && row("del", "حذف", onDelete, true)}
      </ul>
    </AppSheetModal>
  );
}

/** «برای چه کسی بفرستم؟» — پزشک‌هایی که با آن‌ها گفتگو دارید، تازه‌ترین اول. */
export function SendToDoctorSheet({ open, item, onClose, onSent }) {
  const [targets, setTargets] = useState(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    fetchShareTargets()
      .then((list) => alive && setTargets(Array.isArray(list) ? list : []))
      .catch(() => alive && setTargets([]));
    return () => {
      alive = false;
    };
  }, [open]);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQ("");
      setPicked(null);
      setTargets(null);
    }
  }

  const shown = useMemo(() => {
    const t = q.trim();
    return (targets || []).filter((x) => !t || String(x.name || "").includes(t));
  }, [targets, q]);

  const send = async () => {
    if (!picked || busy) return;
    setBusy(true);
    try {
      await shareItem(item.ref, picked.ticket_id);
      showSuccessToast(`برای ${doctorLabel(picked.name)} فرستاده شد.`);
      onSent?.(picked);
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "فرستاده نشد."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      className="hrp-sheet"
      header={<SheetHead title="برای چه کسی بفرستم؟" onClose={onClose} />}
      footer={
        <div className="hrp-sheet__foot">
          <button type="button" className="hr-btn hr-btn--primary hrs-confirm" disabled={!picked || busy} onClick={send}>
            {busy ? "در حال فرستادن…" : "فرستادن"}
          </button>
        </div>
      }
    >
      <div className="hrs" dir="rtl">
        {item?.title && <p className="hrs-note hrs-note--top">{item.title}</p>}
        {(targets?.length || 0) > 6 && <input className="hrp-input hrs-search" type="search" placeholder="جست‌وجوی نام پزشک" value={q} onChange={(e) => setQ(e.target.value)} />}
        {targets == null && <p className="hrs-note">در حال باز کردن…</p>}
        {targets != null && targets.length === 0 && <p className="hrs-note">هنوز با پزشکی گفتگو نکرده‌اید.</p>}
        <ul className="hrs-visits" role="radiogroup">
          {shown.map((t) => (
            <li key={t.provider_remote_id}>
              <label className="hrs-visit">
                <input type="radio" name="hr-send-target" checked={picked?.provider_remote_id === t.provider_remote_id} onChange={() => setPicked(t)} />
                <span
                  className="hrp-mini-avatar hrs-avatar"
                  style={{
                    background: getAvatarColorForUser(t.provider_remote_id),
                  }}
                  aria-hidden
                >
                  {getAvatarInitials(t.name || "پ")}
                </span>
                <span className="hrs-visit__main">
                  <span className="hrs-visit__title">{doctorLabel(t.name)}</span>
                  {t.last_at && <span className="hrs-sub">آخرین گفتگو {formatRecordDate(t.last_at)}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="hrs-note">پیامی در گفتگو با همین پزشک فرستاده می‌شود و فقط همین مورد را می‌بیند.</p>
      </div>
    </AppSheetModal>
  );
}

/**
 * «پنهان از پزشک‌ها»: از همه، یا فقط از پزشک‌هایی که الان پرونده را می‌بینند.
 * current = { all: boolean, grantIds: number[] }
 */
export function HideFromDoctorsSheet({ open, item, grants = [], current, onClose, onSaved }) {
  const [mode, setMode] = useState("all");
  const [ids, setIds] = useState([]);
  const [busy, setBusy] = useState(false);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const some = (current?.grantIds || []).length > 0 && !current?.all;
      setMode(current?.all || !some ? "all" : "some");
      setIds(current?.grantIds || []);
    }
  }

  const hiddenNow = Boolean(current?.all || (current?.grantIds || []).length);
  const save = async (target) => {
    if (busy) return;
    setBusy(true);
    try {
      await setItemVisibility(item.ref, target);
      showSuccessToast(target === "none" ? "دوباره دیده می‌شود." : "پنهان شد.");
      onSaved?.(target);
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id) => setIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const canSave = mode === "all" || ids.length > 0;

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      className="hrp-sheet"
      header={<SheetHead title="پنهان از پزشک‌ها" onClose={onClose} />}
      footer={
        <div className="hrp-sheet__foot hrs-foot">
          <button type="button" className="hr-btn hr-btn--primary hrs-confirm" disabled={!canSave || busy} onClick={() => save(mode === "all" ? "all" : ids)}>
            پنهان کن
          </button>
          {hiddenNow && (
            <button type="button" className="hr-btn hrs-confirm" disabled={busy} onClick={() => save("none")}>
              دوباره نشان بده
            </button>
          )}
        </div>
      }
    >
      <div className="hrs" dir="rtl">
        {item?.title && <p className="hrs-note hrs-note--top">{item.title}</p>}
        <ul className="hrs-visits" role="radiogroup">
          <li>
            <label className="hrs-visit">
              <input type="radio" name="hr-hide-mode" checked={mode === "all"} onChange={() => setMode("all")} />
              <span className="hrs-visit__main">
                <span className="hrs-visit__title">همه‌ی پزشک‌ها</span>
                <span className="hrs-sub">پزشک‌هایی که بعداً اجازه بگیرند هم نمی‌بینند</span>
              </span>
            </label>
          </li>
          {grants.length > 0 && (
            <li>
              <label className="hrs-visit">
                <input type="radio" name="hr-hide-mode" checked={mode === "some"} onChange={() => setMode("some")} />
                <span className="hrs-visit__main">
                  <span className="hrs-visit__title">فقط پزشک‌های مشخص</span>
                </span>
              </label>
            </li>
          )}
        </ul>
        {mode === "some" && (
          <ul className="hrs-visits hrs-visits--nested">
            {grants.map((g) => (
              <li key={g.id}>
                <label className="hrs-visit">
                  <input type="checkbox" checked={ids.includes(g.id)} onChange={() => toggle(g.id)} />
                  <span className="hrs-visit__main">
                    <span className="hrs-visit__title">{doctorLabel(g.grantee_name)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="hrs-note">در پرونده‌ی خودتان سر جایش می‌ماند.</p>
      </div>
    </AppSheetModal>
  );
}
