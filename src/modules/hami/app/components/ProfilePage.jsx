/**
 * ProfilePage – پروفایل من؛ هدر هماهنگ با صفحه چت‌ها، دکمه‌های آیکنی، نام و آواتار کاربر
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { getMyProfile, updateMyProfile } from "../api/profile";
import {
  getVisitReadinessAlertsEnabled,
  setVisitReadinessAlertsEnabled,
} from "../utils/visitReadinessPreference";
import { useDoctorProfile } from "../context/DoctorProfileContext";
import { useCurrentUser } from "../context/CurrentUserContext";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import { pazireshProfileAvatarUrl } from "../utils/pazireshAvatarUrl";
import classNames from "@/common/utils/classNames";
import ProfileHeroShell, { GLASS_BASE, GLASS_ROUND, ProfileHeroAction } from "./ProfileHeroShell";
import ProfileShareButton from "./ProfileShareButton";
import { useHealthRecord } from "./healthRecord/useHealthRecord";
import { toUserMessage } from "../utils/userMessage";

const BACK_LINK = classNames(GLASS_BASE, GLASS_ROUND);
const CARD_SHADOW = "shadow-[0_1px_3px_rgba(15,23,42,0.04)]";
const BTN =
  "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border-none p-0 transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const BTN_ICON = classNames(BTN, "bg-transparent text-slate-500 hover:enabled:bg-slate-100 hover:enabled:text-primary");
const BTN_PRIMARY = classNames(BTN, "bg-primary text-white hover:enabled:bg-blue-600 hover:enabled:text-white");
const BTN_ADD = classNames(BTN, "bg-slate-100 text-primary hover:enabled:bg-primary/10");
const SPINNER = "inline-block size-[18px] animate-spin rounded-full border-2 border-current border-r-transparent";
const INPUT =
  "box-border w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[0.95rem] text-slate-800 transition placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15";
const TEXTAREA = classNames(INPUT, "mb-2.5 min-h-24 resize-y");
const GROUP_ITEM = "flex items-start gap-3.5 border-t border-slate-200 px-5 py-4 first:border-t-0";
const ICON_FANCY =
  "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/[0.06] text-primary [&_svg]:size-[18px] [&_svg]:shrink-0";
const EDIT = "flex min-w-0 flex-1 flex-col pt-0.5";
const VIEW =
  "group box-border flex min-h-10 min-w-0 flex-1 cursor-pointer items-start justify-between gap-3 rounded-lg py-2.5 transition-colors hover:bg-slate-100 focus:bg-slate-100 focus:outline-none";
const VIEW_MULTILINE = classNames(VIEW, "items-end");
const VIEW_CONTENT = "flex min-w-0 flex-1 flex-col gap-[5px]";
const EDIT_HINT =
  "flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors group-hover:text-primary [&_svg]:block";
const LABEL = "m-0 text-[0.8rem] font-bold text-slate-800";
const TEXT = "m-0 min-w-0 text-[0.95rem] leading-normal text-slate-800";
const EDIT_ACTIONS = "mt-2.5 flex flex-wrap items-center gap-2";
const CHIP = "inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-[5px] text-[0.8rem] text-primary";
const PLACEHOLDER_PILL =
  "border border-dashed border-black/10 bg-slate-200 text-slate-400";

const MAX_SHORT = 60;
const MAX_LONG = 500;
const MAX_TAG_LEN = 20;
const MAX_TAGS = 10;
const MAX_LABEL_LEN = 20;
const MAX_LINKS = 1;

function ensureHttp(url) {
  const u = (url || "").trim();
  if (!u) return u;
  const lower = u.toLowerCase();
  if (lower.startsWith("http://") || lower.startsWith("https://")) return u;
  return `https://${u}`;
}

function buildPayload(shortDescription, longDescription, tags, links) {
  const linksToSend = links
    .map((l) => {
      const rawUrl = (l.url || "").trim();
      if (!rawUrl.length) return null;
      return {
        url: ensureHttp(rawUrl),
        label: (l.label || "").trim().slice(0, MAX_LABEL_LEN) || null,
      };
    })
    .filter(Boolean);
  return {
    short_description: shortDescription.slice(0, MAX_SHORT).trim() || null,
    long_description: longDescription.slice(0, MAX_LONG).trim() || null,
    tags: tags.slice(0, MAX_TAGS),
    links: linksToSend.length > 0 ? linksToSend : [],
  };
}

export default function ProfilePage() {
  const { displayName: userName, remoteId: profileRemoteId } = useCurrentUser();
  const { enabled: healthRecordEnabled } = useHealthRecord();
  const avatarUrl = profileRemoteId ? pazireshProfileAvatarUrl(profileRemoteId) : null;
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState(null);
  const [error, setError] = useState(null);
  const [sectionSuccess, setSectionSuccess] = useState(null);

  const [shortDescription, setShortDescription] = useState("");
  const [longDescription, setLongDescription] = useState("");
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState("");
  const [links, setLinks] = useState([{ url: "", label: "" }]);

  const [editingShort, setEditingShort] = useState(false);
  const [editingLong, setEditingLong] = useState(false);
  const [editingTags, setEditingTags] = useState(false);
  const [editingLinks, setEditingLinks] = useState(false);
  const [fetchP24Loading, setFetchP24Loading] = useState(false);
  // eslint-disable-next-line no-unused-vars -- kept for the commented-out section below
  const [visitReadinessAlertsOn, setVisitReadinessAlertsOn] = useState(true);

  const { fetchDoctorProfile } = useDoctorProfile();
  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  const tagInputRef = useRef(tagInput);
  tagInputRef.current = tagInput;

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMyProfile();
      const hasData =
        data &&
        ((data.short_description && data.short_description.trim()) ||
          (data.long_description && data.long_description.trim()) ||
          (Array.isArray(data.tags) && data.tags.length > 0) ||
          (Array.isArray(data.links) && data.links.length > 0));
      if (hasData) {
        setShortDescription(data.short_description || "");
        setLongDescription(data.long_description || "");
        const loadedTags = Array.isArray(data.tags) ? data.tags : [];
        tagsRef.current = loadedTags;
        setTags(loadedTags);
        const linkList =
          Array.isArray(data.links) && data.links.length > 0
            ? [{ url: data.links[0].url || "", label: data.links[0].label || "" }]
            : [{ url: "", label: "" }];
        setLinks(linkList);
      } else {
        setShortDescription("");
        setLongDescription("");
        tagsRef.current = [];
        setTags([]);
        setLinks([{ url: "", label: "" }]);
      }
    } catch (e) {
      setError(toUserMessage(e?.message, "خطا در بارگذاری پروفایل"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    setVisitReadinessAlertsOn(getVisitReadinessAlertsEnabled());
  }, []);

  // eslint-disable-next-line no-unused-vars -- kept for the commented-out section below
  const handleVisitReadinessAlertsChange = useCallback((event) => {
    const on = event.currentTarget.checked;
    setVisitReadinessAlertsOn(on);
    setVisitReadinessAlertsEnabled(on);
  }, []);

  const handleFetchFromP24 = useCallback(async () => {
    setFetchP24Loading(true);
    setError(null);
    try {
      const doctor = await fetchDoctorProfile();
      if (doctor) {
        const short = doctor.short_description || "";
        const long = doctor.long_description || "";
        const t = Array.isArray(doctor.tags) ? doctor.tags : [];
        const linkList = Array.isArray(doctor.links) && doctor.links.length > 0
          ? [{ url: doctor.links[0].url || "", label: doctor.links[0].label || "" }]
          : [{ url: "", label: "" }];
        setShortDescription(short);
        setLongDescription(long);
        tagsRef.current = t;
        setTags(t);
        setLinks(linkList);
        await updateMyProfile(buildPayload(short, long, t, linkList));
        showSuccessToast("اطلاعات فراخوانی شد.");
      } else {
        showErrorToast("بارگذاری اطلاعات از پذیرش۲۴ انجام نشد.");
      }
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "خطا در بارگذاری"));
    } finally {
      setFetchP24Loading(false);
    }
  }, [fetchDoctorProfile]);

  const saveSection = useCallback(
    async (section) => {
      setSavingSection(section);
      setError(null);
      setSectionSuccess(null);
      try {
        let tagsToSave = tagsRef.current;
        if (section === "tags") {
          const t = tagInputRef.current.trim().slice(0, MAX_TAG_LEN);
          if (t && tagsToSave.length < MAX_TAGS && !tagsToSave.includes(t)) {
            tagsToSave = [...tagsToSave, t];
            tagsRef.current = tagsToSave;
            setTags(tagsToSave);
            setTagInput("");
          }
        }
        await updateMyProfile(
          buildPayload(shortDescription, longDescription, tagsToSave, links)
        );
        setSectionSuccess(section);
        if (section === "short") setEditingShort(false);
        if (section === "long") setEditingLong(false);
        if (section === "tags") setEditingTags(false);
        if (section === "links") setEditingLinks(false);
        setTimeout(() => setSectionSuccess(null), 2000);
      } catch (e) {
        setError(toUserMessage(e?.message, "خطا در ذخیره"));
      } finally {
        setSavingSection(null);
      }
    },
    [shortDescription, longDescription, links]
  );

  const addTag = () => {
    const t = tagInput.trim().slice(0, MAX_TAG_LEN);
    if (!t || tags.length >= MAX_TAGS) return;
    if (tags.includes(t)) return;
    const next = [...tagsRef.current, t];
    tagsRef.current = next;
    setTags(next);
    setTagInput("");
  };

  const removeTag = (index) => {
    const next = tagsRef.current.filter((_, i) => i !== index);
    tagsRef.current = next;
    setTags(next);
  };

  // eslint-disable-next-line no-unused-vars -- kept for the commented-out section below
  const addLink = () => {
    if (links.length >= MAX_LINKS) return;
    setLinks((prev) => [...prev, { url: "", label: "" }]);
  };

  const updateLink = (index, field, value) => {
    setLinks((prev) =>
      prev.map((l, i) => {
        if (i !== index) return l;
        if (field === "label")
          return { ...l, label: value.slice(0, MAX_LABEL_LEN) };
        return { ...l, url: value };
      })
    );
  };

  // eslint-disable-next-line no-unused-vars -- kept for the commented-out section below
  const removeLink = (index) => {
    if (links.length <= 1) return;
    setLinks((prev) => prev.filter((_, i) => i !== index));
  };

  const heroSubtitle = loading ? "در حال بارگذاری..." : "پروفایل من";

  if (loading) {
    return (
      <div className="flex min-h-[var(--viewport-height,100dvh)] flex-col bg-slate-100" dir="rtl">
        <ProfileHeroShell
          remoteId={profileRemoteId}
          fullName={userName}
          avatarUrl={avatarUrl}
          name={userName || "کاربر"}
          subtitle="در حال بارگذاری..."
          toolbarEnd={
            <Link
              to="/chats"
              className={BACK_LINK}
              aria-label="بازگشت به لیست گفتگوها"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
          }
          actions={
            <ProfileShareButton
              variant="action"
              remoteId={profileRemoteId}
              displayName={userName}
            />
          }
        />
        <div className="relative z-[1] mx-auto box-border flex min-h-[200px] w-full max-w-[560px] flex-1 flex-col items-center justify-center gap-4 overflow-y-auto rounded-t-[20px] bg-slate-100 px-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-4 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] min-[550px]:px-4">
          <div className="flex min-h-[200px] flex-1 items-center justify-center gap-2.5 text-[0.9rem] text-slate-400">
            <span className="size-2 animate-pulse rounded-full bg-primary" />
            <span>در حال بارگذاری...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[var(--viewport-height,100dvh)] flex-col bg-slate-100" dir="rtl">
      <ProfileHeroShell
        remoteId={profileRemoteId}
        fullName={userName}
        avatarUrl={avatarUrl}
        name={userName || "کاربر"}
        subtitle={heroSubtitle}
        toolbarEnd={
          <Link
            to="/chats"
            className={BACK_LINK}
            aria-label="بازگشت به لیست گفتگوها"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
        }
        actions={
          <>
            <ProfileHeroAction
              label={fetchP24Loading ? "در حال بارگذاری" : "پذیرش ۲۴"}
              disabled={fetchP24Loading}
              onClick={handleFetchFromP24}
              title="فراخوانی اطلاعات از پذیرش ۲۴"
              icon={
                fetchP24Loading ? (
                  <span className={classNames(SPINNER, "text-primary")} aria-hidden />
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M21 12a9 9 0 1 1-3-6.7" />
                    <path d="M21 3v6h-6" />
                  </svg>
                )
              }
            />
            <ProfileShareButton
              variant="action"
              remoteId={profileRemoteId}
              displayName={userName}
            />
          </>
        }
      />

      {error && (
        <div className="relative z-[5] mx-3 -mt-2 rounded-[var(--app-alert-radius)] border border-[var(--app-alert-error-border)] bg-[var(--app-alert-error-bg)] px-3.5 py-2.5 text-[0.8125rem] font-semibold leading-[1.45] text-[var(--app-alert-error-color)] shadow-[var(--app-alert-error-shadow)] backdrop-blur-[14px]" role="alert">
          {error}
        </div>
      )}

      <div className="relative z-[1] mx-auto box-border flex w-full max-w-[560px] flex-1 flex-col gap-4 overflow-y-auto rounded-t-[20px] bg-slate-100 px-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-4 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] min-[550px]:px-4">
      <div className="flex min-w-0 flex-col gap-4">
        {healthRecordEnabled && profileRemoteId != null && (
          <Link
            to="/chat-health-record"
            className={`mb-2.5 flex cursor-pointer flex-col gap-2 rounded-[18px] bg-white px-5 py-[18px] text-inherit no-underline ${CARD_SHADOW}`}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="mb-[0.35rem] mt-0 text-[0.95rem] font-semibold text-slate-900">پرونده‌ی سلامت</p>
                <p className="m-0 text-[0.8rem] leading-normal text-slate-500">آزمایش‌ها، نسخه‌ها و خلاصه‌ی ویزیت‌های شما</p>
              </div>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m15 18-6-6 6-6" />
              </svg>
            </div>
          </Link>
        )}

        {/*
        <section className="profile-card profile-card--settings" aria-labelledby="profile-visit-readiness-label">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p id="profile-visit-readiness-label" className="mb-[0.35rem] mt-0 text-[0.95rem] font-semibold text-slate-900">
                اعلان «برای دریافت ویزیت جدید آماده‌ام»
              </p>
              <p className="m-0 text-[0.8rem] leading-normal text-slate-500">
                نمایش پیام‌های آمادگی ویزیت که از سامانه برای شما فرستاده می‌شود. با خاموش کردن، فقط
                همین نوع اعلان‌ها متوقف می‌شوند.
              </p>
            </div>
            <Switch
              checked={visitReadinessAlertsOn}
              onChange={handleVisitReadinessAlertsChange}
              aria-labelledby="profile-visit-readiness-label"
            />
          </div>
        </section>
        */}

        <div className={`overflow-hidden rounded-[18px] bg-white ${CARD_SHADOW}`}>
        <section className={GROUP_ITEM}>
          <span className={ICON_FANCY} aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7V4h16v3" />
              <path d="M9 20h6" />
              <path d="M12 4v16" />
            </svg>
          </span>
          {editingShort ? (
            <div className={EDIT}>
              <input
                type="text"
                maxLength={MAX_SHORT + 1}
                value={shortDescription}
                onChange={(e) =>
                  setShortDescription(e.target.value.slice(0, MAX_SHORT))
                }
                placeholder="یک جمله درباره خودتان"
                className={INPUT}
                autoFocus
              />
              <div className={EDIT_ACTIONS}>
                <span className="me-auto text-xs text-slate-400">{shortDescription.length}/{MAX_SHORT}</span>
                <button
                  type="button"
                  className={BTN_ICON}
                  onClick={() => setEditingShort(false)}
                  title="انصراف"
                  aria-label="انصراف"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  onClick={() => saveSection("short")}
                  disabled={savingSection === "short"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "short" ? (
                    <span className={SPINNER} aria-hidden />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                      <polyline points="17 21 17 13 7 13 7 21" />
                      <polyline points="7 3 7 8 15 8" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div
              className={VIEW}
              onClick={() => setEditingShort(true)}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.preventDefault(), setEditingShort(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className={VIEW_CONTENT}>
                <p className={LABEL}>تخصص</p>
                <p className={TEXT}>
                  {shortDescription || <span className="text-slate-400">یک جمله درباره خودتان</span>}
                </p>
              </div>
              <span className={EDIT_HINT} title="ویرایش">
                {sectionSuccess === "short" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5" /></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
                )}
              </span>
            </div>
          )}
        </section>

        <section className={GROUP_ITEM}>
          <span className={ICON_FANCY} aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M16 13H8" />
              <path d="M16 17H8" />
            </svg>
          </span>
          {editingLong ? (
            <div className={EDIT}>
              <textarea
                maxLength={MAX_LONG + 1}
                rows={4}
                value={longDescription}
                onChange={(e) =>
                  setLongDescription(e.target.value.slice(0, MAX_LONG))
                }
                placeholder="توضیح بیشتر درباره خودتان..."
                className={TEXTAREA}
                autoFocus
              />
              <div className={EDIT_ACTIONS}>
                <span className="me-auto text-xs text-slate-400">{longDescription.length}/{MAX_LONG}</span>
                <button
                  type="button"
                  className={BTN_ICON}
                  onClick={() => setEditingLong(false)}
                  title="انصراف"
                  aria-label="انصراف"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  onClick={() => saveSection("long")}
                  disabled={savingSection === "long"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "long" ? (
                    <span className={SPINNER} aria-hidden />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                      <polyline points="17 21 17 13 7 13 7 21" />
                      <polyline points="7 3 7 8 15 8" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div
              className={VIEW_MULTILINE}
              onClick={() => setEditingLong(true)}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.preventDefault(), setEditingLong(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className={VIEW_CONTENT}>
                <p className={LABEL}>درباره من</p>
                <p className={TEXT}>
                  {longDescription || <span className="text-slate-400">توضیح بیشتر درباره خودتان...</span>}
                </p>
              </div>
              <span className={EDIT_HINT} title="ویرایش">
                {sectionSuccess === "long" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5" /></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
                )}
              </span>
            </div>
          )}
        </section>

        <section className={GROUP_ITEM}>
          <span className={ICON_FANCY} aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2H2v10l9.29 9.29c.94.94 2.46.94 3.4 0l6.6-6.6c.94-.94.94-2.46 0-3.4L12 2z" />
              <path d="M7 7h.01" />
            </svg>
          </span>
          {editingTags ? (
            <div className={EDIT}>
              <div className="mb-2.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex min-w-[100px] flex-1 items-center rounded-full border border-transparent bg-primary/10 px-3.5 py-1.5 text-primary transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
                  <input
                    type="text"
                    maxLength={MAX_TAG_LEN + 1}
                    value={tagInput}
                    onChange={(e) =>
                      setTagInput(e.target.value.slice(0, MAX_TAG_LEN))
                    }
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.preventDefault(), addTag())
                    }
                    placeholder="برچسب جدید"
                    className="w-auto min-w-0 flex-1 rounded-none border-none bg-transparent p-0 text-[0.8rem] text-inherit shadow-none placeholder:text-primary placeholder:opacity-70 focus:outline-none focus:ring-0"
                  />
                </span>
                <button
                  type="button"
                  className={BTN_ADD}
                  onClick={addTag}
                  disabled={tags.length >= MAX_TAGS}
                  title="افزودن برچسب"
                  aria-label="افزودن برچسب"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag, i) => (
                  <span key={`${tag}-${i}`} className={CHIP}>
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(i)}
                      className="m-0 cursor-pointer border-none bg-transparent p-0 text-[1.05rem] leading-none text-primary opacity-80 hover:opacity-100"
                      aria-label="حذف برچسب"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className={EDIT_ACTIONS}>
                <button
                  type="button"
                  className={BTN_ICON}
                  onClick={() => setEditingTags(false)}
                  title="انصراف"
                  aria-label="انصراف"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  onClick={() => saveSection("tags")}
                  disabled={savingSection === "tags"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "tags" ? (
                    <span className={SPINNER} aria-hidden />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                      <polyline points="17 21 17 13 7 13 7 21" />
                      <polyline points="7 3 7 8 15 8" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div
              className={VIEW}
              onClick={() => setEditingTags(true)}
              onKeyDown={(e) =>
                e.key === "Enter" &&
                (e.preventDefault(), setEditingTags(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className={VIEW_CONTENT}>
                <p className={LABEL}>تخصص‌های مرتبط</p>
                <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {tags.length > 0 ? (
                    tags.map((tag, i) => (
                      <span key={`${tag}-${i}`} className={CHIP}>
                        {tag}
                      </span>
                    ))
                  ) : (
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={classNames("inline-flex items-center rounded-full px-2.5 py-[5px] text-[0.8rem]", PLACEHOLDER_PILL)}>برچسب</span>
                      <span className={classNames("inline-flex size-9 items-center justify-center rounded-lg", PLACEHOLDER_PILL)} aria-hidden>
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
                      </span>
                    </span>
                  )}
                </div>
              </div>
              <span className={EDIT_HINT} title="ویرایش">
                {sectionSuccess === "tags" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5" /></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
                )}
              </span>
            </div>
          )}
        </section>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <section className={`mb-0 flex items-start gap-3.5 rounded-[18px] border border-primary/15 bg-[linear-gradient(180deg,rgba(56,97,251,0.06),rgba(56,97,251,0.015))] px-5 py-[18px] ${CARD_SHADOW}`}>
          <span className={ICON_FANCY} aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2v4M16 2v4M3.5 9h17M5 4.5h14A1.5 1.5 0 0120.5 6v14a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 20V6A1.5 1.5 0 015 4.5z" />
            </svg>
          </span>
          {editingLinks ? (
            <div className={EDIT}>
              <div className="mb-1 flex flex-col gap-2.5">
                <span className="inline-block w-fit rounded-lg bg-primary px-[18px] py-2.5 text-[0.9rem] font-semibold text-white shadow-[0_1px_3px_rgba(56,97,251,0.25)]" aria-hidden>لینک</span>
                <input
                  type="url"
                  value={links[0]?.url ?? ""}
                  onChange={(e) => updateLink(0, "url", e.target.value)}
                  placeholder="https://..."
                  className={INPUT}
                />
                <input
                  type="text"
                  maxLength={MAX_LABEL_LEN + 1}
                  value={links[0]?.label ?? ""}
                  onChange={(e) => updateLink(0, "label", e.target.value)}
                  placeholder="عنوان لینک (اختیاری)"
                  className={INPUT}
                />
              </div>
              <div className={EDIT_ACTIONS}>
                <button
                  type="button"
                  className={BTN_ICON}
                  onClick={() => setEditingLinks(false)}
                  title="انصراف"
                  aria-label="انصراف"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  onClick={() => saveSection("links")}
                  disabled={savingSection === "links"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "links" ? (
                    <span className={SPINNER} aria-hidden />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                      <polyline points="17 21 17 13 7 13 7 21" />
                      <polyline points="7 3 7 8 15 8" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div
              className={VIEW}
              onClick={() => setEditingLinks(true)}
              onKeyDown={(e) =>
                e.key === "Enter" &&
                (e.preventDefault(), setEditingLinks(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
                {links.some((l) => (l.url || "").trim()) ? (
                  links
                    .filter((l) => (l.url || "").trim())
                    .map((link, i) => (
                      <a
                        key={i}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full max-w-full items-center justify-center overflow-hidden text-ellipsis whitespace-nowrap rounded-[14px] bg-transparent px-5 py-3.5 text-[0.95rem] font-bold text-primary no-underline transition-colors hover:bg-primary/[0.06]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {link.label || link.url}
                      </a>
                    ))
                ) : (
                  <span className="text-slate-400">لینک و عنوان (اختیاری)</span>
                )}
              </div>
              <span className={EDIT_HINT} title="ویرایش">
                {sectionSuccess === "links" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5" /></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
                )}
              </span>
            </div>
          )}
        </section>
      </div>
      </div>
    </div>
  );
}
