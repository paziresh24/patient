/**
 * ProfilePage – پروفایل من؛ هدر هماهنگ با صفحه چت‌ها، دکمه‌های آیکنی، نام و آواتار کاربر
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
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
import { Briefcase, Check, ChevronLeft, FileText, HeartPulse, Link2, Plus, RefreshCw, Save, Tag, X } from "lucide-react";
import BackIcon from "@/common/components/icons/back";
import { RowChip, Note, SettingsSection, SettingsRow } from "./settings/SettingsShell";
import ProfileHeroShell, { GLASS_BASE, GLASS_ROUND, ProfileHeroAction } from "./ProfileHeroShell";
import ProfileShareButton from "./ProfileShareButton";
import { useHealthRecord } from "./healthRecord/useHealthRecord";
import { toUserMessage } from "../utils/userMessage";

const BACK_LINK = classNames(GLASS_BASE, GLASS_ROUND);
const BTN =
  "inline-flex size-10 cursor-pointer items-center justify-center rounded-full border-none p-0 transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const BTN_ICON = classNames(BTN, "bg-transparent text-slate-500 active:enabled:bg-black/[0.06]");
const BTN_PRIMARY = classNames(BTN, "bg-primary text-white active:enabled:opacity-85");
const BTN_ADD = classNames(BTN, "bg-slate-100 text-primary active:enabled:bg-primary/10");
const SPINNER = "inline-block size-[18px] animate-spin rounded-full border-2 border-current border-r-transparent";
const INPUT =
  "box-border w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[15px] text-[#222] transition placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15";
const TEXTAREA = classNames(INPUT, "mb-2.5 min-h-24 resize-y");
const GROUP_ITEM =
  "relative flex items-start gap-[19px] ps-[18px] pe-4 after:pointer-events-none after:absolute after:bottom-0 after:end-0 after:start-[65px] after:h-px after:bg-black/[0.08] after:content-[''] last:after:hidden";
const EDIT = "flex min-w-0 flex-1 flex-col py-3";
const VIEW =
  "group box-border flex min-h-[50px] min-w-0 flex-1 cursor-pointer items-start justify-between gap-3 py-3 transition-colors active:bg-black/[0.06] focus:outline-none";
const VIEW_MULTILINE = classNames(VIEW, "items-end");
const VIEW_CONTENT = "flex min-w-0 flex-1 flex-col gap-[5px]";
const EDIT_HINT =
  "flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors group-hover:text-primary [&_svg]:block";
const LABEL = "m-0 text-[12.5px] leading-[19px] text-[#767c86]";
const TEXT = "m-0 min-w-0 text-[15px] leading-[23px] text-[#222]";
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
  const navigate = useNavigate();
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
      <div className="flex min-h-[var(--viewport-height,100dvh)] flex-col bg-[#F2F2F2]" dir="rtl">
        <ProfileHeroShell
          remoteId={profileRemoteId}
          fullName={userName}
          avatarUrl={avatarUrl}
          name={userName || "کاربر"}
          subtitle="در حال بارگذاری..."
          toolbarStart={
          <Link to="/chats" className={BACK_LINK} aria-label="بازگشت به لیست گفتگوها">
            <BackIcon className="h-6 w-6" aria-hidden />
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
        <div className="relative z-[1] mx-auto box-border flex min-h-[200px] w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 overflow-y-auto bg-[#F2F2F2] px-3 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2">
          <div className="flex min-h-[200px] flex-1 items-center justify-center gap-2.5 text-[0.9rem] text-slate-400">
            <span className="size-2 animate-pulse rounded-full bg-primary" />
            <span>در حال بارگذاری...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[var(--viewport-height,100dvh)] flex-col bg-[#F2F2F2]" dir="rtl">
      <ProfileHeroShell
        remoteId={profileRemoteId}
        fullName={userName}
        avatarUrl={avatarUrl}
        name={userName || "کاربر"}
        subtitle={heroSubtitle}
        toolbarStart={
          <Link to="/chats" className={BACK_LINK} aria-label="بازگشت به لیست گفتگوها">
            <BackIcon className="h-6 w-6" aria-hidden />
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
                  <RefreshCw size={20} strokeWidth={2} aria-hidden />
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
        <Note tone="error" role="alert" className="mx-3 mt-1">{error}</Note>
      )}

      <div className="relative z-[1] mx-auto box-border flex w-full max-w-lg flex-1 flex-col gap-3 overflow-y-auto bg-[#F2F2F2] px-3 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2">
      <div className="flex min-w-0 flex-col gap-3">
        {healthRecordEnabled && profileRemoteId != null && (
          <SettingsSection>
            <SettingsRow
              icon={HeartPulse}
              iconColor="bg-rose-500"
              title="پرونده‌ی سلامت"
              subtitle="آزمایش‌ها، نسخه‌ها و خلاصه‌ی ویزیت‌های شما"
              onClick={() => navigate("/chat-health-record")}
            />
          </SettingsSection>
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

        <div className="overflow-hidden rounded-[14px] bg-white pb-1">
        <section className={GROUP_ITEM}>
          <RowChip icon={Briefcase} color="bg-sky-500" className="mt-3" />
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
                  <X size={18} strokeWidth={2} aria-hidden />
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
                    <Save size={18} strokeWidth={2} aria-hidden />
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
                  <Check size={16} strokeWidth={2} />
                ) : (
                  <ChevronLeft size={16} strokeWidth={2} />
                )}
              </span>
            </div>
          )}
        </section>

        <section className={GROUP_ITEM}>
          <RowChip icon={FileText} color="bg-amber-500" className="mt-3" />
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
                  <X size={18} strokeWidth={2} aria-hidden />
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
                    <Save size={18} strokeWidth={2} aria-hidden />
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
                  <Check size={16} strokeWidth={2} />
                ) : (
                  <ChevronLeft size={16} strokeWidth={2} />
                )}
              </span>
            </div>
          )}
        </section>

        <section className={GROUP_ITEM}>
          <RowChip icon={Tag} color="bg-green-500" className="mt-3" />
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
                  <Plus size={18} strokeWidth={2} aria-hidden />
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
                  <X size={18} strokeWidth={2} aria-hidden />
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
                    <Save size={18} strokeWidth={2} aria-hidden />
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
                        <Plus size={18} strokeWidth={2} aria-hidden />
                      </span>
                    </span>
                  )}
                </div>
              </div>
              <span className={EDIT_HINT} title="ویرایش">
                {sectionSuccess === "tags" ? (
                  <Check size={16} strokeWidth={2} />
                ) : (
                  <ChevronLeft size={16} strokeWidth={2} />
                )}
              </span>
            </div>
          )}
        </section>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <section className="flex items-start gap-[19px] overflow-hidden rounded-[14px] bg-white ps-[18px] pe-4">
          <RowChip icon={Link2} color="bg-violet-500" className="mt-3" />
          {editingLinks ? (
            <div className={EDIT}>
              <div className="mb-1 flex flex-col gap-2.5">
                <span className="inline-block w-fit rounded-xl bg-primary px-[18px] py-2.5 text-[0.9rem] font-semibold text-white " aria-hidden>لینک</span>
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
                  <X size={18} strokeWidth={2} aria-hidden />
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
                    <Save size={18} strokeWidth={2} aria-hidden />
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
                        className="inline-flex w-full max-w-full items-center justify-center overflow-hidden text-ellipsis whitespace-nowrap rounded-xl bg-transparent px-5 py-3.5 text-[15px] font-medium text-primary no-underline transition-colors active:bg-primary/[0.06]"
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
                  <Check size={16} strokeWidth={2} />
                ) : (
                  <ChevronLeft size={16} strokeWidth={2} />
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
