import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "../router";
import { startOnlineVisitChat } from "../api/onlineVisitChat";
import OvStatusScreen from "./OvStatusScreen";

/** /chats/ov/start?slug=<slug پروفایل پزشک> — از دکمهٔ «ویزیت آنلاین» سایت می‌آید و بیمار را وارد گفت‌وگوی منتظر پرداخت می‌کند. */
export default function OvStartPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const started = useRef(false);

  const run = async () => {
    const r = await startOnlineVisitChat(params.get("slug"));
    if (r.ok) navigate(`/chats/${r.data.ticketId ?? r.data.ticket_id}`, { replace: true });
    else if (r.status === 401) setError("برای ادامه وارد شوید و دوباره تلاش کنید.");
    else if (r.code === "DOCTOR_NOT_ENABLED") setError("ویزیت آنلاین از این مسیر برای این پزشک فعال نیست.");
    else setError(r.message);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // فقط یک بار هنگام باز شدن صفحه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return error ? (
    <OvStatusScreen
      message={error}
      onRetry={() => {
        setError("");
        run();
      }}
    />
  ) : (
    <OvStatusScreen message="در حال باز کردن گفت‌وگو…" />
  );
}
