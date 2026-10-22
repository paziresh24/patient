import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Group, Text, Textarea } from "@mantine/core";
import { useCurrentUser } from "../context/CurrentUserContext";
import {
  addAdminOwnerTrustExclusion,
  adminOverrideOwnerTrustRestriction,
  adminRescoreOwnerTrustOwner,
  fetchAdminOwnerTrustCaseDetail,
  fetchAdminOwnerTrustCases,
  fetchAdminOwnerTrustExclusions,
  removeAdminOwnerTrustExclusion,
} from "../api/ownerTrust";
import { modals, openConfirmModal, showAlert } from "../utils/modals";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import "./OwnerTrustAdminPage.css";
import { toUserMessage } from "../utils/userMessage";

function promptLiftReason() {
  return new Promise((resolve) => {
    let reason = "";

    modals.open({
      title: "رفع محدودیت",
      dir: "rtl",
      centered: true,
      closeOnClickOutside: false,
      children: (
        <>
          <Text size="sm" mb="sm">
            لطفاً دلیل رفع محدودیت را بنویسید.
          </Text>
          <Textarea
            placeholder="دلیل..."
            minRows={3}
            autosize
            onChange={(event) => {
              reason = event.currentTarget.value;
            }}
          />
          <Group justify="flex-end" mt="md" gap="sm">
            <Button
              variant="default"
              onClick={() => {
                modals.closeAll();
                resolve(null);
              }}
            >
              انصراف
            </Button>
            <Button
              color="red"
              onClick={() => {
                const trimmed = reason.trim();
                if (!trimmed) {
                  showAlert({ title: "توجه", message: "دلیل الزامی است." });
                  return;
                }
                modals.closeAll();
                resolve(trimmed);
              }}
            >
              تأیید
            </Button>
          </Group>
        </>
      ),
    });
  });
}

function SettingsBackButton({ onClick }) {
  return (
    <button type="button" className="cl-settings__back" onClick={onClick}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="m15 18-6-6 6-6" />
      </svg>
      بازگشت
    </button>
  );
}

export default function OwnerTrustAdminPage() {
  const navigate = useNavigate();
  const { isAdmin, loading: userLoading } = useCurrentUser();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cases, setCases] = useState([]);
  const [selectedCaseId, setSelectedCaseId] = useState(null);
  const [caseDetail, setCaseDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [exclusions, setExclusions] = useState([]);
  const [newExcludeOwnerId, setNewExcludeOwnerId] = useState("");
  const [newExcludeNote, setNewExcludeNote] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const redirectIfForbidden = useCallback(
    (err) => {
      if (err?.status === 403) {
        navigate("/chats", { replace: true });
        return true;
      }
      return false;
    },
    [navigate]
  );

  const loadExclusions = useCallback(async () => {
    try {
      const rows = await fetchAdminOwnerTrustExclusions();
      setExclusions(rows || []);
    } catch (err) {
      if (redirectIfForbidden(err)) return;
      console.error("Failed to load exclusions", err);
    }
  }, [redirectIfForbidden]);

  const loadCases = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchAdminOwnerTrustCases({ limit: 100 });
      setCases(rows || []);
    } catch (err) {
      if (redirectIfForbidden(err)) return;
      setError(toUserMessage(err?.message, "بارگذاری پرونده‌ها ناموفق بود."));
    } finally {
      setLoading(false);
    }
  }, [redirectIfForbidden]);

  const openCase = useCallback(
    async (caseId) => {
      setSelectedCaseId(caseId);
      setDetailLoading(true);
      setCaseDetail(null);
      try {
        const detail = await fetchAdminOwnerTrustCaseDetail(caseId);
        setCaseDetail(detail);
      } catch (err) {
        if (redirectIfForbidden(err)) return;
        showErrorToast(toUserMessage(err?.message, "بارگذاری جزئیات ناموفق بود."));
        setSelectedCaseId(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [redirectIfForbidden]
  );

  useEffect(() => {
    if (userLoading) return;
    if (!isAdmin) {
      navigate("/chats", { replace: true });
      return;
    }
    loadCases();
    loadExclusions();
  }, [userLoading, isAdmin, navigate, loadCases, loadExclusions]);

  const handleLift = async (ownerId) => {
    const reason = await promptLiftReason();
    if (!reason) return;

    setActionBusy(true);
    try {
      await adminOverrideOwnerTrustRestriction(ownerId, { action: "lift", reason });
      showSuccessToast("محدودیت برداشته شد.");
      await loadCases();
      if (selectedCaseId) await openCase(selectedCaseId);
    } catch (err) {
      if (redirectIfForbidden(err)) return;
      showErrorToast(toUserMessage(err?.message, "رفع محدودیت ناموفق بود."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRescore = async (ownerId) => {
    setActionBusy(true);
    try {
      await adminRescoreOwnerTrustOwner(ownerId);
      showSuccessToast("امتیازدهی مجدد انجام شد.");
      if (selectedCaseId) await openCase(selectedCaseId);
    } catch (err) {
      if (redirectIfForbidden(err)) return;
      showErrorToast(toUserMessage(err?.message, "امتیازدهی مجدد ناموفق بود."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddExclusion = async () => {
    const ownerId = parseInt(newExcludeOwnerId, 10);
    if (!Number.isFinite(ownerId) || ownerId <= 0) {
      showErrorToast("شناسه کاربر (owner_id) نامعتبر است.");
      return;
    }

    setActionBusy(true);
    try {
      await addAdminOwnerTrustExclusion({
        owner_id: ownerId,
        reason: "false_positive",
        note: newExcludeNote.trim() || undefined,
      });
      setNewExcludeOwnerId("");
      setNewExcludeNote("");
      await loadExclusions();
      await loadCases();
      showSuccessToast("کاربر از پایش حذف شد.");
    } catch (err) {
      if (redirectIfForbidden(err)) return;
      showErrorToast(toUserMessage(err?.message, "افزودن استثنا ناموفق بود."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveExclusion = (ownerId) => {
    openConfirmModal({
      title: "حذف استثنا",
      children: `کاربر ${ownerId} دوباره وارد فرآیند امتیازدهی شود؟`,
      labels: { confirm: "بله", cancel: "انصراف" },
      closeOnConfirm: false,
      onConfirm: async () => {
        setActionBusy(true);
        try {
          await removeAdminOwnerTrustExclusion(ownerId);
          modals.closeAll();
          await loadExclusions();
          showSuccessToast("استثنا برداشته شد.");
        } catch (err) {
          if (redirectIfForbidden(err)) return;
          showAlert({ title: "خطا", message: toUserMessage(err?.message, "حذف استثنا ناموفق بود.") });
        } finally {
          setActionBusy(false);
        }
      },
    });
  };

  if (userLoading || (isAdmin && loading)) {
    return (
      <div className="cl-settings" dir="rtl">
        <header className="cl-settings__topbar">
          <SettingsBackButton onClick={() => navigate(-1)} />
        </header>
        <div className="cl-settings__loading">
          <span className="cl-settings__loading-dot" />
          در حال بارگذاری...
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <div className="cl-settings" dir="rtl">
      <header className="cl-settings__topbar">
        <SettingsBackButton onClick={() => navigate(-1)} />
      </header>

      <div className="cl-settings__scroll">
        <div className="cl-settings__hero cl-settings__hero--banner">
          <div className="cl-settings__hero-glow" aria-hidden />
          <div className="cl-settings__hero-icon" aria-hidden>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <h1 className="cl-settings__hero-title">مدیریت Owner Trust</h1>
          <p className="cl-settings__hero-lead">
            پرونده‌های بررسی رفتار کاربر، استثناهای false positive و عملیات پشتیبانی.
          </p>
        </div>

        {error && (
          <div className="cl-settings__error" role="alert">
            {error}
          </div>
        )}

        <section className="cl-settings__card">
          <h2 className="ot-admin__section-title">حذف دستی از پایش (False Positive)</h2>
          <div className="ot-admin__exclusion-form">
            <input
              type="number"
              className="ot-admin__input"
              placeholder="owner_id"
              value={newExcludeOwnerId}
              onChange={(e) => setNewExcludeOwnerId(e.target.value)}
            />
            <input
              type="text"
              className="ot-admin__input"
              placeholder="یادداشت (اختیاری)"
              value={newExcludeNote}
              onChange={(e) => setNewExcludeNote(e.target.value)}
            />
            <button
              type="button"
              className="ot-admin__btn ot-admin__btn--primary"
              disabled={actionBusy}
              onClick={handleAddExclusion}
            >
              افزودن
            </button>
          </div>
          <ul className="ot-admin__list">
            {exclusions.map((item) => (
              <li key={item.owner_id} className="ot-admin__exclusion-item">
                <span>
                  {item.full_name || "—"} ({item.owner_id})
                  {item.note ? ` — ${item.note}` : ""}
                </span>
                <button
                  type="button"
                  className="ot-admin__btn ot-admin__btn--danger"
                  disabled={actionBusy}
                  onClick={() => handleRemoveExclusion(item.owner_id)}
                >
                  حذف
                </button>
              </li>
            ))}
            {exclusions.length === 0 ? <li className="ot-admin__empty">لیست استثناها خالی است.</li> : null}
          </ul>
        </section>

        <div className="ot-admin__grid">
          <section className="cl-settings__card">
            <h2 className="ot-admin__section-title">پرونده‌ها</h2>
            <div className="ot-admin__case-list">
              {cases.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ot-admin__case-btn${selectedCaseId === item.id ? " is-selected" : ""}`}
                  onClick={() => openCase(item.id)}
                >
                  <div className="ot-admin__case-btn-title">
                    کاربر {item.owner_id} — پرونده #{item.id}
                  </div>
                  <div className="ot-admin__case-btn-meta">
                    وضعیت: {item.status} | امتیاز: {item.risk_score_at_creation} | آراء: {item.current_quorum}/
                    {item.required_quorum}
                  </div>
                </button>
              ))}
              {!loading && cases.length === 0 ? (
                <p className="ot-admin__empty">پرونده‌ای یافت نشد.</p>
              ) : null}
            </div>
          </section>

          <section className="cl-settings__card">
            <h2 className="ot-admin__section-title">جزئیات پرونده</h2>
            {detailLoading ? (
              <p className="ot-admin__empty">در حال بارگذاری جزئیات...</p>
            ) : !caseDetail ? (
              <p className="ot-admin__empty">یک پرونده را انتخاب کنید.</p>
            ) : (
              <div className="ot-admin__detail">
                <p className="ot-admin__detail-row">
                  <strong>کاربر:</strong> {caseDetail.case.owner_id}
                </p>
                <p className="ot-admin__detail-row">
                  <strong>وضعیت:</strong> {caseDetail.case.status}
                </p>
                <p className="ot-admin__detail-row">
                  <strong>امتیاز ریسک:</strong> {caseDetail.case.risk_score_at_creation}
                </p>
                <p className="ot-admin__detail-row">
                  <strong>آراء:</strong> {caseDetail.case.current_quorum}/{caseDetail.case.required_quorum}
                </p>

                <div className="ot-admin__actions">
                  <button
                    type="button"
                    className="ot-admin__btn ot-admin__btn--danger"
                    disabled={actionBusy}
                    onClick={() => handleLift(caseDetail.case.owner_id)}
                  >
                    رفع محدودیت
                  </button>
                  <button
                    type="button"
                    className="ot-admin__btn"
                    disabled={actionBusy}
                    onClick={() => handleRescore(caseDetail.case.owner_id)}
                  >
                    امتیازدهی مجدد
                  </button>
                </div>

                <h3 className="ot-admin__subheading">رأی‌های پزشک</h3>
                <ul className="ot-admin__list">
                  {(caseDetail.votes || []).map((vote) => (
                    <li key={vote.id}>
                      پزشک {vote.doctor_id}: {vote.decision}
                      {vote.category ? ` (${vote.category})` : ""}
                    </li>
                  ))}
                  {(caseDetail.votes || []).length === 0 ? <li>رأیی ثبت نشده.</li> : null}
                </ul>

                <h3 className="ot-admin__subheading">سیگنال‌های اخیر</h3>
                <ul className="ot-admin__list">
                  {(caseDetail.signals || []).slice(0, 10).map((signal) => (
                    <li key={signal.id}>
                      {signal.signal_type}: +{signal.score}
                    </li>
                  ))}
                  {(caseDetail.signals || []).length === 0 ? <li>سیگنالی ثبت نشده.</li> : null}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
