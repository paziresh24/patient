import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "../router";
import { failOnlineVisitChat } from "../api/onlineVisitChat";
import OvStatusScreen from "./OvStatusScreen";

/** /chats/ov/failed?ref=<کلید گفت‌وگو> — سایت وقتی ثبت نوبت بعد از پرداخت نشد بیمار را اینجا می‌آورد: پیام خطا و دکمهٔ تلاش مجدد در گفت‌وگو. */
export default function OvFailedPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [message, setMessage] = useState(params.get("ref") ? "در حال بازگشت به گفت‌وگو…" : "لینک ناقص است.");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const ref = params.get("ref");
    if (!ref) return;
    failOnlineVisitChat(ref, "").then((r) => {
      if (r.ok) navigate(`/chats/${r.data.ticketId ?? r.data.ticket_id}`, { replace: true });
      else setMessage(r.message);
    });
    // فقط یک بار هنگام باز شدن صفحه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <OvStatusScreen message={message} />;
}
