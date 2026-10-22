/**
 * ProfilePage – پروفایل من؛ هدر هماهنگ با صفحه چت‌ها، دکمه‌های آیکنی، نام و آواتار کاربر
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { Switch } from "@mantine/core";
import { getMyProfile, updateMyProfile } from "../api/profile";
import {
  getVisitReadinessAlertsEnabled,
  setVisitReadinessAlertsEnabled,
} from "../utils/visitReadinessPreference";
import { useDoctorProfile } from "../context/DoctorProfileContext";
import { useCurrentUser } from "../context/CurrentUserContext";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import { pazireshProfileAvatarUrl } from "../utils/pazireshAvatarUrl";
import ProfileHeroShell, { ProfileHeroAction } from "./ProfileHeroShell";
import ProfileShareButton from "./ProfileShareButton";
import { useHealthRecord } from "./healthRecord/useHealthRecord";
import "./ProfilePage.css";
import { toUserMessage } from "../utils/userMessage";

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
      <div className="profile-page" dir="rtl">
        <ProfileHeroShell
          remoteId={profileRemoteId}
          fullName={userName}
          avatarUrl={avatarUrl}
          name={userName || "کاربر"}
          subtitle="در حال بارگذاری..."
          toolbarEnd={
            <Link
              to="/chats"
              className="profile-hero__glass-btn profile-hero__glass-btn--round"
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
        <div className="profile-page__body profile-page__body--loading">
          <div className="profile-page__loading">
            <span className="profile-page__loading-dot" />
            <span>در حال بارگذاری...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-page" dir="rtl">
      <ProfileHeroShell
        remoteId={profileRemoteId}
        fullName={userName}
        avatarUrl={avatarUrl}
        name={userName || "کاربر"}
        subtitle={heroSubtitle}
        toolbarEnd={
          <Link
            to="/chats"
            className="profile-hero__glass-btn profile-hero__glass-btn--round"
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
                  <span className="profile-page__spinner profile-page__spinner--hero" aria-hidden />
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
        <div className="profile-page__toast profile-page__toast--error" role="alert">
          {error}
        </div>
      )}

      <div className="profile-page__body">
      <div className="profile-page__main">
        {healthRecordEnabled && profileRemoteId != null && (
          <Link
            to="/chat-health-record"
            className="profile-card profile-card--settings profile-card--link"
          >
            <div className="profile-card__settings-row">
              <div>
                <p className="profile-card__settings-label">پرونده‌ی سلامت</p>
                <p className="profile-card__settings-hint">آزمایش‌ها، نسخه‌ها و خلاصه‌ی ویزیت‌های شما</p>
              </div>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m15 18-6-6 6-6" />
              </svg>
            </div>
          </Link>
        )}

        {/*
        <section className="profile-card profile-card--settings" aria-labelledby="profile-visit-readiness-label">
          <div className="profile-card__settings-row">
            <div>
              <p id="profile-visit-readiness-label" className="profile-card__settings-label">
                اعلان «برای دریافت ویزیت جدید آماده‌ام»
              </p>
              <p className="profile-card__settings-hint">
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

        <div className="profile-card-group">
        <section className="profile-card-group__item profile-card--short">
          <span className="profile-card__icon profile-card__icon--fancy" aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7V4h16v3" />
              <path d="M9 20h6" />
              <path d="M12 4v16" />
            </svg>
          </span>
          {editingShort ? (
            <div className="profile-card__edit">
              <input
                type="text"
                maxLength={MAX_SHORT + 1}
                value={shortDescription}
                onChange={(e) =>
                  setShortDescription(e.target.value.slice(0, MAX_SHORT))
                }
                placeholder="یک جمله درباره خودتان"
                className="profile-card__input"
                autoFocus
              />
              <div className="profile-card__edit-actions">
                <span className="profile-card__count">{shortDescription.length}/{MAX_SHORT}</span>
                <button
                  type="button"
                  className="profile-card__btn profile-card__btn--icon"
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
                  className="profile-card__btn profile-card__btn--icon profile-card__btn--primary"
                  onClick={() => saveSection("short")}
                  disabled={savingSection === "short"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "short" ? (
                    <span className="profile-page__spinner" aria-hidden />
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
              className="profile-card__view"
              onClick={() => setEditingShort(true)}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.preventDefault(), setEditingShort(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className="profile-card__view-content">
                <p className="profile-card__label">تخصص</p>
                <p className="profile-card__text">
                  {shortDescription || <span className="profile-card__placeholder">یک جمله درباره خودتان</span>}
                </p>
              </div>
              <span className="profile-card__edit-hint" title="ویرایش">
                {sectionSuccess === "short" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5" /></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
                )}
              </span>
            </div>
          )}
        </section>

        <section className="profile-card-group__item profile-card--long">
          <span className="profile-card__icon profile-card__icon--fancy" aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M16 13H8" />
              <path d="M16 17H8" />
            </svg>
          </span>
          {editingLong ? (
            <div className="profile-card__edit">
              <textarea
                maxLength={MAX_LONG + 1}
                rows={4}
                value={longDescription}
                onChange={(e) =>
                  setLongDescription(e.target.value.slice(0, MAX_LONG))
                }
                placeholder="توضیح بیشتر درباره خودتان..."
                className="profile-card__textarea"
                autoFocus
              />
              <div className="profile-card__edit-actions">
                <span className="profile-card__count">{longDescription.length}/{MAX_LONG}</span>
                <button
                  type="button"
                  className="profile-card__btn profile-card__btn--icon"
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
                  className="profile-card__btn profile-card__btn--icon profile-card__btn--primary"
                  onClick={() => saveSection("long")}
                  disabled={savingSection === "long"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "long" ? (
                    <span className="profile-page__spinner" aria-hidden />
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
              className="profile-card__view profile-card__view--multiline"
              onClick={() => setEditingLong(true)}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.preventDefault(), setEditingLong(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className="profile-card__view-content">
                <p className="profile-card__label">درباره من</p>
                <p className="profile-card__text">
                  {longDescription || <span className="profile-card__placeholder">توضیح بیشتر درباره خودتان...</span>}
                </p>
              </div>
              <span className="profile-card__edit-hint" title="ویرایش">
                {sectionSuccess === "long" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5" /></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
                )}
              </span>
            </div>
          )}
        </section>

        <section className="profile-card-group__item profile-card--tags">
          <span className="profile-card__icon profile-card__icon--fancy" aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2H2v10l9.29 9.29c.94.94 2.46.94 3.4 0l6.6-6.6c.94-.94.94-2.46 0-3.4L12 2z" />
              <path d="M7 7h.01" />
            </svg>
          </span>
          {editingTags ? (
            <div className="profile-card__edit">
              <div className="profile-card__tag-row">
                <span className="profile-card__tag-input-wrap">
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
                    className="profile-card__input profile-card__tag-input"
                  />
                </span>
                <button
                  type="button"
                  className="profile-card__btn profile-card__btn--icon profile-card__btn--add"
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
              <div className="profile-card__chips">
                {tags.map((tag, i) => (
                  <span key={`${tag}-${i}`} className="profile-card__chip">
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(i)}
                      className="profile-card__chip-remove"
                      aria-label="حذف برچسب"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="profile-card__edit-actions">
                <button
                  type="button"
                  className="profile-card__btn profile-card__btn--icon"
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
                  className="profile-card__btn profile-card__btn--icon profile-card__btn--primary"
                  onClick={() => saveSection("tags")}
                  disabled={savingSection === "tags"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "tags" ? (
                    <span className="profile-page__spinner" aria-hidden />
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
              className="profile-card__view"
              onClick={() => setEditingTags(true)}
              onKeyDown={(e) =>
                e.key === "Enter" &&
                (e.preventDefault(), setEditingTags(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className="profile-card__view-content">
                <p className="profile-card__label">تخصص‌های مرتبط</p>
                <div className="profile-card__chips profile-card__chips--view">
                  {tags.length > 0 ? (
                    tags.map((tag, i) => (
                      <span key={`${tag}-${i}`} className="profile-card__chip">
                        {tag}
                      </span>
                    ))
                  ) : (
                    <span className="profile-card__placeholder-tag-row">
                      <span className="profile-card__placeholder-tag">برچسب</span>
                      <span className="profile-card__placeholder-add" aria-hidden>
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
                      </span>
                    </span>
                  )}
                </div>
              </div>
              <span className="profile-card__edit-hint" title="ویرایش">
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

      <div className="profile-page__aside">
        <section className="profile-card profile-card--links">
          <span className="profile-card__icon profile-card__icon--fancy" aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2v4M16 2v4M3.5 9h17M5 4.5h14A1.5 1.5 0 0120.5 6v14a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 20V6A1.5 1.5 0 015 4.5z" />
            </svg>
          </span>
          {editingLinks ? (
            <div className="profile-card__edit">
              <div className="profile-card__link-block">
                <span className="profile-card__link-button-face" aria-hidden>لینک</span>
                <input
                  type="url"
                  value={links[0]?.url ?? ""}
                  onChange={(e) => updateLink(0, "url", e.target.value)}
                  placeholder="https://..."
                  className="profile-card__input profile-card__link-url-only"
                />
                <input
                  type="text"
                  maxLength={MAX_LABEL_LEN + 1}
                  value={links[0]?.label ?? ""}
                  onChange={(e) => updateLink(0, "label", e.target.value)}
                  placeholder="عنوان لینک (اختیاری)"
                  className="profile-card__input profile-card__link-label-only"
                />
              </div>
              <div className="profile-card__edit-actions">
                <button
                  type="button"
                  className="profile-card__btn profile-card__btn--icon"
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
                  className="profile-card__btn profile-card__btn--icon profile-card__btn--primary"
                  onClick={() => saveSection("links")}
                  disabled={savingSection === "links"}
                  title="ذخیره"
                  aria-label="ذخیره"
                >
                  {savingSection === "links" ? (
                    <span className="profile-page__spinner" aria-hidden />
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
              className="profile-card__view"
              onClick={() => setEditingLinks(true)}
              onKeyDown={(e) =>
                e.key === "Enter" &&
                (e.preventDefault(), setEditingLinks(true))
              }
              role="button"
              tabIndex={0}
            >
              <div className="profile-card__links-view">
                {links.some((l) => (l.url || "").trim()) ? (
                  links
                    .filter((l) => (l.url || "").trim())
                    .map((link, i) => (
                      <a
                        key={i}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="profile-card__link-item profile-card__link-item--button"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {link.label || link.url}
                      </a>
                    ))
                ) : (
                  <span className="profile-card__placeholder">لینک و عنوان (اختیاری)</span>
                )}
              </div>
              <span className="profile-card__edit-hint" title="ویرایش">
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
