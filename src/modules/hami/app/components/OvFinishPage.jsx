import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "../router";
import { failOnlineVisitChat, finishOnlineVisitChat } from "../api/onlineVisitChat";
import OvStatusScreen from "./OvStatusScreen";

const MAX_TRIES = 8;
const WAIT_MS = 2000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * /chats/ov/finish?ref=<کلید گفت‌وگو>&book=<شناسهٔ نوبت> — سایت بعد از ثبت نوبت بیمار را اینجا می‌آورد.
 * سرور نوبت را می‌سنجد و گفت‌وگو را برای پزشک باز می‌کند. اگر پرداخت هنوز تأیید نشده چند بار دوباره می‌پرسد.
 * اگر نوبت درست نبود، گفت‌وگو با پیام خطا و دکمهٔ تلاش مجدد بسته می‌شود.
 */
export default function OvFinishPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const linkOk = Boolean(params.get("ref") && params.get("book"));
  const [message, setMessage] = useState(linkOk ? "در حال باز کردن گفت‌وگو…" : "لینک ناقص است.");
  const [failed, setFailed] = useState(!linkOk);
  const started = useRef(false);

  const run = async () => {
    const ref = params.get("ref");
    const book = params.get("book");
    if (!ref || !book) return;
    let last = null;
    for (let i = 0; i < MAX_TRIES; i += 1) {
      last = await finishOnlineVisitChat(ref, book);
      if (last.ok) return navigate(`/chats/${last.data.ticketId ?? last.data.ticket_id}`, { replace: true });
      if (last.code !== "NOT_PAID_YET") break;
      await sleep(WAIT_MS);
    }
    if (last?.code === "NOT_PAID_YET" || last?.status === 401 || last?.status >= 500) {
      setFailed(true);
      setMessage("هنوز پرداخت تأیید نشده. چند لحظه بعد دوباره تلاش کنید.");
      return;
    }
    // نوبت درست نیست: گفت‌وگو با پیام خطا بسته می‌شود و همان‌جا تلاش مجدد دارد
    const f = await failOnlineVisitChat(ref, "");
    if (f.ok) return navigate(`/chats/${f.data.ticketId ?? f.data.ticket_id}`, { replace: true });
    setFailed(true);
    setMessage(last?.message || "باز کردن گفت‌وگو انجام نشد.");
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // فقط یک بار هنگام باز شدن صفحه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <OvStatusScreen
      message={message}
      onRetry={
        failed
          ? () => {
              setFailed(false);
              setMessage("در حال باز کردن گفت‌وگو…");
              run();
            }
          : null
      }
    />
  );
}
