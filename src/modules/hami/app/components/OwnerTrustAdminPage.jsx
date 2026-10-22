import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import classNames from "@/common/utils/classNames";
import { SettingsPage, SettingsCard, Note, TextArea, TextInput, SettingsLoading } from "./settings/SettingsShell";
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
          <p className="mb-2 text-[14px] text-[#222]">لطفاً دلیل رفع محدودیت را بنویسید.</p>
          <TextArea
            placeholder="دلیل..."
            rows={3}
            onChange={(event) => {
              reason = event.currentTarget.value;
            }}
          />
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[14px] text-[#222]"
              onClick={() => {
                modals.closeAll();
                resolve(null);
              }}
            >
              انصراف
            </button>
            <button
              type="button"
              className="rounded-xl bg-red-500 px-4 py-2 text-[14px] font-medium text-white"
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
            </button>
          </div>
        </>
      ),
    });
  });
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

  const pageProps = {
    title: "مدیریت Owner Trust",
    onBack: () => navigate(-1),
    className: "cl-settings",
    contentClassName: "max-w-5xl",
  };

  if (userLoading || (isAdmin && loading)) {
    return (
      <SettingsPage {...pageProps}>
        <SettingsLoading />
      </SettingsPage>
    );
  }

  if (!isAdmin) {
    return null;
  }

  const listClass = "m-0 list-disc ps-[18px] text-[13px] leading-[1.6] text-[#222] [&>li]:mb-1.5";
  const emptyClass = "text-[14px] text-[#767c86]";
  const btnClass =
    "rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-[#222] hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-60";
  const btnPrimary = "!border-primary !bg-primary !text-white";
  const btnDanger = "!border-red-200 !bg-red-50 !text-red-700";

  return (
    <SettingsPage {...pageProps}>
      <p className="px-1 text-[13px] leading-[22px] text-[#767c86]">
        پرونده‌های بررسی رفتار کاربر، استثناهای false positive و عملیات پشتیبانی.
      </p>

      {error && (
        <Note tone="error" role="alert">
          {error}
        </Note>
      )}

      <SettingsCard title="حذف دستی از پایش (False Positive)">
        <div className="flex flex-wrap gap-2">
          <TextInput
            type="number"
            className="min-w-[120px] flex-[1_1_140px]"
            placeholder="owner_id"
            value={newExcludeOwnerId}
            onChange={(e) => setNewExcludeOwnerId(e.target.value)}
          />
          <TextInput
            type="text"
            className="min-w-[120px] flex-[1_1_140px]"
            placeholder="یادداشت (اختیاری)"
            value={newExcludeNote}
            onChange={(e) => setNewExcludeNote(e.target.value)}
          />
          <button
            type="button"
            className={classNames(btnClass, btnPrimary)}
            disabled={actionBusy}
            onClick={handleAddExclusion}
          >
            افزودن
          </button>
        </div>
        <ul className={listClass + " !list-none !ps-0"}>
          {exclusions.map((item) => (
            <li key={item.owner_id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {item.full_name || "—"} ({item.owner_id})
                {item.note ? ` — ${item.note}` : ""}
              </span>
              <button
                type="button"
                className={classNames(btnClass, btnDanger)}
                disabled={actionBusy}
                onClick={() => handleRemoveExclusion(item.owner_id)}
              >
                حذف
              </button>
            </li>
          ))}
          {exclusions.length === 0 ? <li className={emptyClass}>لیست استثناها خالی است.</li> : null}
        </ul>
      </SettingsCard>

      <div className="grid grid-cols-1 gap-3 [@media(min-width:900px)]:grid-cols-2">
        <SettingsCard title="پرونده‌ها">
          <div className="flex flex-col gap-2">
            {cases.map((item) => (
              <button
                key={item.id}
                type="button"
                className={classNames(
                  "rounded-[14px] border bg-white px-3.5 py-3 text-start transition-colors hover:border-primary/40",
                  selectedCaseId === item.id ? "border-2 border-primary" : "border-slate-200"
                )}
                onClick={() => openCase(item.id)}
              >
                <div className="text-[14px] font-bold text-[#222]">
                  کاربر {item.owner_id} — پرونده #{item.id}
                </div>
                <div className="mt-1 text-[12px] text-[#767c86]">
                  وضعیت: {item.status} | امتیاز: {item.risk_score_at_creation} | آراء: {item.current_quorum}/
                  {item.required_quorum}
                </div>
              </button>
            ))}
            {!loading && cases.length === 0 ? (
              <p className={emptyClass}>پرونده‌ای یافت نشد.</p>
            ) : null}
          </div>
        </SettingsCard>

        <SettingsCard title="جزئیات پرونده">
          {detailLoading ? (
            <p className={emptyClass}>در حال بارگذاری جزئیات...</p>
          ) : !caseDetail ? (
            <p className={emptyClass}>یک پرونده را انتخاب کنید.</p>
          ) : (
            <div className="flex flex-col gap-2.5 text-[14px] leading-[1.55] text-[#222]">
              <p>
                <strong className="font-bold">کاربر:</strong> {caseDetail.case.owner_id}
              </p>
              <p>
                <strong className="font-bold">وضعیت:</strong> {caseDetail.case.status}
              </p>
              <p>
                <strong className="font-bold">امتیاز ریسک:</strong> {caseDetail.case.risk_score_at_creation}
              </p>
              <p>
                <strong className="font-bold">آراء:</strong> {caseDetail.case.current_quorum}/{caseDetail.case.required_quorum}
              </p>

              <div className="my-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={classNames(btnClass, btnDanger)}
                  disabled={actionBusy}
                  onClick={() => handleLift(caseDetail.case.owner_id)}
                >
                  رفع محدودیت
                </button>
                <button
                  type="button"
                  className={btnClass}
                  disabled={actionBusy}
                  onClick={() => handleRescore(caseDetail.case.owner_id)}
                >
                  امتیازدهی مجدد
                </button>
              </div>

              <h3 className="text-[13px] font-semibold text-primary">رأی‌های پزشک</h3>
              <ul className={listClass}>
                {(caseDetail.votes || []).map((vote) => (
                  <li key={vote.id}>
                    پزشک {vote.doctor_id}: {vote.decision}
                    {vote.category ? ` (${vote.category})` : ""}
                  </li>
                ))}
                {(caseDetail.votes || []).length === 0 ? <li>رأیی ثبت نشده.</li> : null}
              </ul>

              <h3 className="text-[13px] font-semibold text-primary">سیگنال‌های اخیر</h3>
              <ul className={listClass}>
                {(caseDetail.signals || []).slice(0, 10).map((signal) => (
                  <li key={signal.id}>
                    {signal.signal_type}: +{signal.score}
                  </li>
                ))}
                {(caseDetail.signals || []).length === 0 ? <li>سیگنالی ثبت نشده.</li> : null}
              </ul>
            </div>
          )}
        </SettingsCard>
      </div>
    </SettingsPage>
  );
}
