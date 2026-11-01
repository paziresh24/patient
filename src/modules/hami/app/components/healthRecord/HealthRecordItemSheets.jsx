/**
 * کارهای یک مورد پرونده: «فرستادن برای پزشک»، و پشت «بیشتر…» پنهان کردن، پس گرفتن، جابه‌جا و حذف.
 * item = { ref, title, sub } — ref همان نشانی کوتاه سرور است (api/healthRecordShare.js).
 * سرور خودش مورد و گفت‌وگو را می‌سنجد. این‌جا فقط انتخاب ساخته می‌شود.
 */

import { useEffect, useMemo, useState } from "react";
import AppSheetModal from "../AppSheetModal";
import { fetchShareTargets, setItemVisibility, shareItem } from "../../api/healthRecordShare";
import ViolationModalHeader from "../ViolationModalHeader";
import { SettingsButton, SettingsInput, SettingsRadio, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
import { LoadFailed, RowsSkeleton, RowSwitch } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
import { cn, HR, notifyError, notifySuccess } from "./hrUi";
import { toUserMessage } from "../../utils/userMessage";
import { getAvatarColorForUser, getAvatarInitials } from "../UserAvatar";
import { formatRecordDate } from "./formatRecordDate";
import EyeSlashIcon from "@/common/components/icons/eyeSlash";
import ThreeDotsIcon from "@/common/components/icons/threeDots";
import CloseIcon from "@/common/components/icons/close";
export const EyeOffIcon = ({ size = 15 }) => <EyeSlashIcon className={size <= 14 ? "h-3.5 w-3.5" : "h-[15px] w-[15px]"} aria-hidden />;

const MoreIcon = () => <ThreeDotsIcon className="h-[18px] w-[5px]" aria-hidden />;

/** دکمه‌ی «⋮» کنار هر مورد. */
export function ItemMenuButton({ onClick }) {
  return (
    <button type="button" className={cn(HR.iconBtn, HR.itemMenu)} aria-label="کارهای این مورد" onClick={onClick}>
      <MoreIcon />
    </button>
  );
}

/** نشان کوچک «از همه‌ی پزشک‌ها پنهان است» در پرونده‌ی خود بیمار. */
export function HiddenMark() {
  return (
    <span className={HR.hiddenMark} title="از پزشک‌ها پنهان است" aria-label="از پزشک‌ها پنهان است">
      <EyeOffIcon size={14} />
    </span>
  );
}

function SheetHead({ title, onClose }) {
  return (
    <div className={HR.sheetHead}>
      <div className={HR.sheetTitle}>{title}</div>
      <button type="button" className={HR.iconBtn} onClick={onClose} aria-label="بستن">
        <CloseIcon className="h-5 w-5" aria-hidden />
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
    <li key={key} className={HR.groupSheetItem}>
      <button type="button" className={HR.rowButton} onClick={onClick}>
        <span className={HR.rowMain}>
          <span className={cn(HR.rowTitle, danger && HR.dangerText)}>{title}</span>
        </span>
      </button>
    </li>
  );
  return (
    <AppSheetModal open={open} onClose={onClose} className={HR.sheet} header={<SheetHead title={item?.title || "این مورد"} onClose={onClose} />}>
      <ul className={HR.groupSheet}>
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

/** آواتار پزشک در جای آیکون ردیف. */
const doctorAvatar = (t) =>
  function DoctorAvatar() {
    return (
      <span className={cn(HR.miniAvatar, HR.hrsAvatar)} style={{ background: getAvatarColorForUser(t.provider_remote_id) }} aria-hidden>
        {getAvatarInitials(t.name || "پ")}
      </span>
    );
  };

const SheetActions = ({ children }) => <div className="flex shrink-0 flex-col gap-2 pb-[max(14px,env(safe-area-inset-bottom,0px))] pt-3">{children}</div>;

/** «برای چه کسی بفرستم؟» — پزشک‌هایی که با آن‌ها گفت‌وگو دارید، تازه‌ترین اول. */
export function SendToDoctorSheet({ open, item, onClose, onSent }) {
  const [targets, setTargets] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setFailed(false);
    fetchShareTargets()
      .then((list) => alive && setTargets(Array.isArray(list) ? list : []))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [open, attempt]);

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
      notifySuccess(`برای ${doctorLabel(picked.name)} فرستاده شد.`);
      onSent?.(picked);
    } catch (err) {
      notifyError(toUserMessage(err?.message, "فرستاده نشد."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      grouped
      header={<ViolationModalHeader title="برای چه کسی بفرستم؟" subtitle={item?.title} onClose={onClose} />}
      footer={
        <SheetActions>
          <SettingsButton disabled={!picked} loading={busy} onClick={send}>
            فرستادن
          </SettingsButton>
        </SheetActions>
      }
    >
      <div className="flex flex-col gap-3 pb-1">
        {failed ? (
          <LoadFailed onRetry={() => setAttempt((n) => n + 1)} />
        ) : targets == null ? (
          <RowsSkeleton rows={3} />
        ) : targets.length === 0 ? (
          <SettingsSection>
            <p className="m-0 px-[18px] py-4 text-center text-[14px] leading-6 text-[#767c86]">هنوز با پزشکی گفت‌وگو نکرده‌اید.</p>
          </SettingsSection>
        ) : (
          <>
            {targets.length > 6 && (
              <SettingsSection>
                <SettingsInput type="search" aria-label="جستجوی نام پزشک" placeholder="جستجوی نام پزشک" value={q} onValueChange={setQ} />
              </SettingsSection>
            )}
            <SettingsSection dividers={false} footer="پیامی در گفت‌وگو با همین پزشک فرستاده می‌شود و فقط همین مورد را می‌بیند.">
              <div role="radiogroup" aria-label="پزشک">
                {shown.map((t) => (
                  <SettingsRow
                    key={t.provider_remote_id}
                    icon={doctorAvatar(t)}
                    title={doctorLabel(t.name)}
                    subtitle={t.last_at ? `آخرین گفت‌وگو ${formatRecordDate(t.last_at)}` : undefined}
                    onClick={() => setPicked(t)}
                    end={<SettingsRadio checked={picked?.provider_remote_id === t.provider_remote_id} />}
                  />
                ))}
              </div>
            </SettingsSection>
          </>
        )}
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
      notifySuccess(target === "none" ? "دوباره دیده می‌شود." : "پنهان شد.");
      onSaved?.(target);
    } catch (err) {
      notifyError(toUserMessage(err?.message, "انجام نشد."));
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
      grouped
      header={<ViolationModalHeader title="پنهان از پزشک‌ها" subtitle={item?.title} onClose={onClose} />}
      footer={
        <SheetActions>
          <SettingsButton disabled={!canSave} loading={busy} onClick={() => save(mode === "all" ? "all" : ids)}>
            پنهان کن
          </SettingsButton>
          {hiddenNow && (
            <SettingsButton variant="plain" disabled={busy} onClick={() => save("none")}>
              دوباره نشان بده
            </SettingsButton>
          )}
        </SheetActions>
      }
    >
      <div className="flex flex-col gap-3 pb-1">
        <SettingsSection dividers={false} footer="پزشک‌هایی که بعداً اجازه بگیرند هم نمی‌بینند. در پرونده‌ی خودتان سر جایش می‌ماند.">
          <div role="radiogroup" aria-label="پنهان از چه کسی">
            <SettingsRow title="همه‌ی پزشک‌ها" onClick={() => setMode("all")} end={<SettingsRadio checked={mode === "all"} />} />
            {grants.length > 0 && (
              <SettingsRow title="فقط پزشک‌های مشخص" onClick={() => setMode("some")} end={<SettingsRadio checked={mode === "some"} />} />
            )}
          </div>
        </SettingsSection>
        {mode === "some" && (
          <SettingsSection title="پزشک‌ها">
            {grants.map((g) => (
              <SettingsRow
                key={g.id}
                title={doctorLabel(g.grantee_name)}
                onClick={() => toggle(g.id)}
                end={<RowSwitch checked={ids.includes(g.id)} label={doctorLabel(g.grantee_name)} onChange={() => toggle(g.id)} />}
              />
            ))}
          </SettingsSection>
        )}
      </div>
    </AppSheetModal>
  );
}
