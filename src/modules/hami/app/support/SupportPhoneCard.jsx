/**
 * «پشتیبانی تلفنی» of the support site (TicketList → SupportButtons), in the messenger's own look:
 * only doctors (4) and centers (5); whether someone answers now comes from Hami's `issomebodyon`. Centers also
 * get «پشتیبانی تلگرام» (`istgon`). Doctors are called back through the support call webhook; centers file a
 * call-me request (the native new-request form, category 25), as there.
 */
import { useEffect, useState } from "react";
import { Phone, Send } from "lucide-react";
import classNames from "@/common/utils/classNames";
import { getSupportDepartment } from "./supportDepartment";
import { useNavigate } from "../router";

const HAMI_GW = "https://apigw.paziresh24.com/v1/hami";
const DOCTOR_CALL_URL = "https://support-n8n.paziresh24.com/webhook/supportcall-v2?department=4";
const CENTER_CALL_PATH = "/chats/new?department=5&category=25&message=" + encodeURIComponent("لطفا با من تماس بگیرید.");
const TELEGRAM_URL = "https://t.me/paziresh24_support";

async function isOn(url) {
  try {
    const r = await fetch(url, { credentials: "include" });
    if (!r.ok) return false;
    const d = await r.json().catch(() => null);
    return d?.on === true || d?.data?.on === true;
  } catch {
    return false;
  }
}

function Row({ icon, title, on, onClick }) {
  return (
    <button
      type="button"
      disabled={!on}
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-3 py-2.5 text-start disabled:cursor-default"
    >
      <span className={classNames("inline-flex size-10 shrink-0 items-center justify-center rounded-full", on ? "bg-primary/10 text-primary" : "bg-slate-100 text-slate-400")} aria-hidden>
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={classNames("text-[15px] font-medium", on ? "text-slate-900" : "text-slate-500")}>{title}</span>
        <span className="flex items-center gap-1.5 text-[12.5px] text-slate-500">
          <span className={classNames("size-2 rounded-full", on ? "bg-emerald-500" : "bg-slate-300")} aria-hidden />
          {on ? "در دسترس" : "غیرفعال"}
        </span>
      </span>
      {on && <span className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-[13px] font-medium text-white">تماس</span>}
    </button>
  );
}

export default function SupportPhoneCard() {
  const navigate = useNavigate();
  const [state, setState] = useState(null); // { dept, phone, telegram }

  useEffect(() => {
    let alive = true;
    (async () => {
      const dept = await getSupportDepartment();
      if (dept !== 4 && dept !== 5) return;
      const [phone, telegram] = await Promise.all([
        isOn(`${HAMI_GW}/issomebodyon?department=${dept}`),
        dept === 5 ? isOn(`${HAMI_GW}/istgon?department=5`) : Promise.resolve(false),
      ]);
      if (alive) setState({ dept, phone, telegram });
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!state) return null;
  const call = () => {
    if (state.dept === 4) window.open(DOCTOR_CALL_URL, "_blank", "noopener");
    else navigate(CENTER_CALL_PATH);
  };

  return (
    <div className="mb-2 mt-0.5 overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08)]" role="region" aria-label="پشتیبانی تلفنی">
      <Row icon={<Phone size={20} />} title="پشتیبانی تلفنی" on={state.phone} onClick={call} />
      {state.dept === 5 && (
        <div className="border-t border-slate-100">
          <Row icon={<Send size={20} />} title="پشتیبانی تلگرام" on={state.telegram} onClick={() => window.open(TELEGRAM_URL, "_blank", "noopener")} />
        </div>
      )}
    </div>
  );
}
