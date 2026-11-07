#!/usr/bin/env python3
"""MR summary review by the in-house agent (replaces ai-review/avalai).

Flow: give the review agent only the MR link + head commit (it knows how to review and reads the code
itself; no diff or prompt is sent) over its MCP endpoint (griffin_send / griffin_wait, peer token) ->
post its answer as the `#ai-review-summary` note that scripts/ci-auto-merge-safe.sh reads.

Exit codes (job `ai-review` has allow_failure.exit_codes: 42, 43):
  0   READY posted (or this head was already reviewed)
  43  a verdict other than READY was posted: a human must look
  42  the reviewer could not give a verdict (service down, token missing/refused, no answer in time,
      unreadable answer). A warning only: nothing is posted, the rest of the pipeline runs and
      auto-merge-safe (which needs a READY note) leaves the merge to a human.
  1   GITLAB_API_TOKEN missing: a CI misconfiguration, not the reviewer's fault.
On 42 and 43 a `NEEDS_HUMAN mr=... reason=...` line is printed and the owner is asked right away (tell_owner).
Stdlib only: runs in python:3.12-alpine like the other CI scripts.

Env: GRIFFIN_REVIEW_TOKEN (peer token, required), GRIFFIN_MCP_URL, GRIFFIN_REVIEW_AGENT,
GRIFFIN_REVIEW_TIMEOUT_SEC (per attempt, default 600), GRIFFIN_REVIEW_ATTEMPTS (default 2).
"""
from __future__ import annotations

import json
import os
import re
import signal
import sys
import time
import urllib.error
import urllib.request

UNAVAILABLE = 42
NEEDS_HUMAN = 43
MCP_URL = os.environ.get("GRIFFIN_MCP_URL", "https://griffin-beigi.p24cloud.ir/mcp")
TOKEN = os.environ.get("GRIFFIN_REVIEW_TOKEN", "")
AGENT = os.environ.get("GRIFFIN_REVIEW_AGENT", "")
DEADLINE_SEC = int(os.environ.get("GRIFFIN_REVIEW_TIMEOUT_SEC", "600"))
ATTEMPTS = max(1, int(os.environ.get("GRIFFIN_REVIEW_ATTEMPTS", "2")))
CHUNK_FILES = max(5, int(os.environ.get("GRIFFIN_REVIEW_CHUNK_FILES", "25")))  # a bigger MR is read in parts
MAX_NOTE_CHARS = 30000
VERDICTS = ("READY", "NEEDS_WORK", "BLOCKING")
T0 = time.time()
RUNNING_TASK = {"id": ""}
READING = (
    "اگر دیف کل MR در یک فراخوانی خیلی بزرگ بود یا خطای اندازهٔ خروجی گرفتی، همان‌جا نایست: فایل‌ها را یکی‌یکی با path از gitlab_mr_changes بخوان، "
    "از پرخطرترین‌ها (احراز هویت، مسیرهای api، سکرت و کانفیگ، وابستگی‌ها) شروع کن و جلو برو. "
    "بدون خواندن واقعی حکم نده؛ اگر واقعاً نشد، فقط نام فایل‌هایی که نخواندی را بگو."
)
STYLE = (
    "سبک نوشتهٔ بازبینی: نوشته را برای نویسندهٔ MR (و ایجنت او) بنویس، دوم‌شخص و مؤدب با «شما»، فارسی ساده و کوتاه؛ دربارهٔ نویسنده سوم‌شخص حرف نزن. حداکثر ۸ خط، بدون جدول، بدون عنوان‌های قالبی و بدون ایموجی. "
    "خط اول فقط این شکل: «حکم: <READY یا NEEDS_WORK یا BLOCKING> — نتیجه در یک جملهٔ ساده» مثل «مرج می‌شود» یا «برای مرج یک کار مانده» (خط را با کلمهٔ «حکم:» شروع کن). "
    "اگر READY بود: یک تا سه جمله که چه چیزی دیدی و چرا مطمئنی، و تمام. "
    "اگر NEEDS_WORK یا BLOCKING بود: «برای مرج این کارها را انجام دهید:» و فهرست شماره‌دار حداکثر ۴ مورد؛ هر مورد یک جمله با نام فایل داخل بک‌تیک و تغییر دقیق؛ اگر تصمیم با یک نفر است اسم او و همان یک سؤال را بنویس؛ آخرش «بعد از اصلاح، بازبینی دوباره خودکار اجرا می‌شود.» "
    "ایراد جزئی مانع مرج نیست؛ READY بده و یک جمله بگو. خط ریسک فقط اگر متوسط یا زیاد است."
)


class Unavailable(Exception):
    """The reviewer gave no usable verdict. retryable: a second attempt may succeed (agent hiccup)."""

    def __init__(self, message: str, retryable: bool = False):
        super().__init__(message)
        self.retryable = retryable


def log(message: str) -> None:
    print(f"[{time.time() - T0:6.1f}s] {message}", flush=True)


def http(method: str, url: str, headers: dict, body: object | None = None, timeout: int = 60):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.getcode() or 200, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            return exc.code, json.loads(raw)
        except ValueError:
            return exc.code, {"message": raw[:300]}
    except Exception as exc:  # noqa: BLE001 - network errors are "unavailable", never a crash
        return 0, {"message": str(exc)}


def gitlab(path: str, token: str, method: str = "GET", body: object | None = None):
    base = os.environ["CI_API_V4_URL"].rstrip("/")
    code, out = http(method, f"{base}{path}", {"PRIVATE-TOKEN": token, "Content-Type": "application/json"}, body)
    if code not in (200, 201):
        raise Unavailable(f"GitLab {method} {path}: HTTP {code} {str(out)[:160]}")
    return out


def gitlab_all(path: str, token: str) -> list:
    rows: list = []
    for page in range(1, 11):
        batch = gitlab(f"{path}{'&' if '?' in path else '?'}per_page=100&page={page}", token)
        rows.extend(batch)
        if len(batch) < 100:
            break
    return rows


def mcp_call(tool: str, args: dict) -> dict:
    """One griffin_* tool call (stateless JSON-RPC over HTTP); 3 tries for network/5xx blips."""
    payload = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": tool, "arguments": args}}
    headers = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json", "Accept": "application/json"}
    last = ""
    for attempt in range(3):
        code, out = http("POST", MCP_URL, headers, payload, timeout=40)
        if code in (401, 403):
            raise Unavailable(f"agent refused the token (HTTP {code}): check GRIFFIN_REVIEW_TOKEN")
        if code == 200 and isinstance(out, dict):
            if out.get("error"):
                raise Unavailable(f"agent MCP error: {str(out['error'])[:200]}")
            result = out.get("result") or {}
            data = result.get("structuredContent")
            if data is None:
                try:
                    data = json.loads((result.get("content") or [{}])[0].get("text") or "{}")
                except ValueError:
                    data = {}
            if result.get("isError") or data.get("error"):
                raise Unavailable(f"agent: {str(data.get('error') or data)[:200]}")
            return data
        last = f"HTTP {code} {str(out)[:120]}"
        time.sleep(5 * (attempt + 1))
    raise Unavailable(f"agent unreachable: {last}")


def cancel_task(task_id: str) -> None:
    if not task_id:
        return
    try:
        mcp_call("griffin_cancel", {"taskId": task_id})
    except Unavailable:
        pass


def send_when_free(args: dict) -> dict:
    """griffin_send, waiting for a free slot: a peer may have only 2 open requests per agent (two MR
    pipelines at once fill them). Not a failure of the reviewer: wait up to ~2 min before giving up."""
    for attempt in range(8):
        try:
            return mcp_call("griffin_send", args)
        except Unavailable as exc:
            if "too many open requests" not in str(exc) or attempt == 7:
                raise
            log(f"agent is busy with other reviews ({attempt + 1}/8); waiting")
            time.sleep(15)
    raise Unavailable("agent stayed busy", retryable=True)


def ask_agent(message: str, message_id: str) -> str:
    args = {"message": message, "fresh": True, "background": True, "messageId": message_id, "waitSec": 12}
    if AGENT:
        args["agent"] = AGENT
    res = send_when_free(args)
    task_id = str(res.get("taskId") or "")
    RUNNING_TASK["id"] = task_id
    log(f"agent task {task_id[:8]} started")
    started = time.time()
    seq = res.get("seq") or 0
    try:
        while True:
            state = res.get("state")
            if state == "completed":
                answer = str(res.get("answer") or "").strip()
                if not answer:
                    raise Unavailable("agent finished with an empty answer", retryable=True)
                return answer
            if state in ("input-required", "auth-required"):
                # Waiting for a human (the owner's approval): nobody answers in CI.
                cancel_task(task_id)
                raise Unavailable(f"agent task needs a human ({state}): a tool it used is gated for the CI peer")
            if state in ("failed", "canceled", "rejected"):
                raise Unavailable(f"agent task ended in state {state}", retryable=True)
            if time.time() - started > DEADLINE_SEC:
                cancel_task(task_id)
                raise Unavailable(f"no answer from the agent within {DEADLINE_SEC}s", retryable=True)
            res = mcp_call("griffin_wait", {"taskId": task_id, "afterSeq": seq, "waitSec": 12})
            seq = res.get("seq", seq)
    finally:
        RUNNING_TASK["id"] = ""


def changed_files(project: str, iid: str, token: str) -> list:
    """One line per changed file (path, new/deleted, +added/-removed): the LIST only, never the code. The agent
    reads the code itself; with the list it can go file by file when the whole diff is too big for one call
    (MR !659: 156 files, the all-in-one call returned 81k chars and the agent gave up)."""
    try:
        diffs = gitlab_all(f"/projects/{project}/merge_requests/{iid}/diffs", token)
    except Unavailable as exc:
        log(f"could not list the changed files ({exc}); asking without the list")
        return []
    lines = []
    for d in diffs:
        body = str(d.get("diff") or "").splitlines()
        added = sum(1 for l in body if l.startswith("+") and not l.startswith("+++"))
        removed = sum(1 for l in body if l.startswith("-") and not l.startswith("---"))
        mark = " (new)" if d.get("new_file") else " (deleted)" if d.get("deleted_file") else ""
        lines.append(f"{d.get('new_path')}{mark} +{added}/-{removed}")
    return lines


def format_files(lines: list) -> str:
    text = "\n".join(lines)
    return f"{len(lines)} files:\n{text[:9000]}" + ("\n..." if len(text) > 9000 else "")


def build_prompt(mr: dict, files: str = "") -> str:
    # How to review (verdict line, risk rules, repo conventions) lives in the review agent's own knowledge,
    # not in this repo: CI says which MR and which commit, how the note should read (a human tone) and how
    # to read a big one. Drop STYLE / READING once the agent's own knowledge says the same.
    listing = f"\n\nفهرست فایل‌های تغییرکرده (مسیر و تعداد خط):\n{files}" if files else ""
    return f"Review this merge request (patient CI): {mr['web_url']}\nHead commit: {mr['sha']}\n\n{STYLE}\n\n{READING}{listing}\n"


def verdict_of(answer: str) -> str:
    """The verdict line = the first line (within the first three non-empty ones, so a heading may come
    first) that names a verdict, and it must name exactly one.

    Only that line counts (auto-merge-safe reads the first line with a verdict word): a READY quoted
    from the diff further down, or a line naming two verdicts, is not a verdict."""
    head = [l.strip() for l in answer.splitlines() if l.strip()][:3]
    for line in head:
        found = [v for v in VERDICTS if re.search(rf"(?<![A-Z_]){v}(?![A-Z_])", line)]
        if len(found) == 1:
            return line
        if found:
            break
    raise Unavailable("the answer does not open with exactly one of READY / NEEDS_WORK / BLOCKING", retryable=True)


def ask_with_retries(prompt: str, base_id: str, need_verdict: bool) -> tuple[str, str]:
    for attempt in range(1, ATTEMPTS + 1):
        try:
            answer = ask_agent(prompt, base_id if attempt == 1 else f"{base_id}-a{attempt}")
            return (verdict_of(answer) if need_verdict else ""), answer
        except Unavailable as exc:
            if not exc.retryable or attempt == ATTEMPTS:
                raise
            log(f"attempt {attempt}/{ATTEMPTS} gave no usable answer ({exc}); trying once more")
    raise Unavailable("no attempt left")


PART = (
    "هر فایل این بخش را کامل بخوان (دیف هر فایل را با path از gitlab_mr_changes) و هیچ‌کدام را جا نینداز. "
    "فقط مشکل‌های واقعی را بنویس: فایل، محل، چه چیزی می‌شکند، پیشنهاد؛ حداکثر ۸ خط و بدون حکم. "
    "اگر مشکلی نبود فقط بنویس «در این بخش مشکلی ندیدم». اگر فایلی را نتوانستی بخوانی، نامش را با عبارت «نخواندم:» بنویس."
)


def review_in_parts(mr: dict, iid: str, files: list) -> tuple[str, str]:
    """A big MR is read completely, part by part (CHUNK_FILES files each, one agent run per part), then a last
    run turns the findings into the verdict. One run cannot read 150 files (MR !659); a partial read never
    becomes a verdict."""
    base_id = f"patient-mr{iid}-{mr['sha'][:12]}-j{os.environ.get('CI_JOB_ID', '0')}"
    parts = [files[i:i + CHUNK_FILES] for i in range(0, len(files), CHUNK_FILES)]
    findings = []
    for n, part in enumerate(parts, 1):
        log(f"reading part {n}/{len(parts)} ({len(part)} files)")
        prompt = (
            f"Review part {n} of {len(parts)} of this merge request (patient CI): {mr['web_url']}\nHead commit: {mr['sha']}\n\n"
            f"{PART}\n\nفایل‌های این بخش:\n" + "\n".join(part) + "\n"
        )
        _, answer = ask_with_retries(prompt, f"{base_id}-p{n}", need_verdict=False)
        findings.append(f"بخش {n} از {len(parts)}:\n{answer.strip()[:2000]}")
    joined = "\n\n".join(findings)
    if "نخواندم:" in joined:
        raise Unavailable("some files could not be read completely; no verdict on a partial read")
    final = (
        f"Review this merge request (patient CI): {mr['web_url']}\nHead commit: {mr['sha']}\n\n{STYLE}\n\n"
        f"این MR کامل و در {len(parts)} بخش خوانده شد ({len(files)} فایل). یافته‌های هر بخش پایین است؛ حکم را بر پایهٔ آن‌ها بده "
        "و فقط برای تأیید یک یافته دوباره سراغ کد برو.\n\n" + joined[:15000] + "\n"
    )
    return ask_with_retries(final, f"{base_id}-final", need_verdict=True)


def review_with_retries(mr: dict, iid: str, files: list) -> tuple[str, str]:
    if len(files) > CHUNK_FILES:
        return review_in_parts(mr, iid, files)
    base_id = f"patient-mr{iid}-{mr['sha'][:12]}-j{os.environ.get('CI_JOB_ID', '0')}"
    return ask_with_retries(build_prompt(mr, format_files(files)), base_id, need_verdict=True)


def rtl(text: str) -> str:
    """Put an invisible right-to-left mark before every line (outside code blocks) whose first letter is Latin,
    so a Persian sentence that happens to start with a file name or a verdict word keeps its direction."""
    out, in_code = [], False
    for line in text.splitlines():
        if line.lstrip().startswith("```"):
            in_code = not in_code
            out.append(line)
            continue
        m = re.match(r"^(\s*(?:[-*+]|\d+[.)])\s+|\s*#{1,6}\s+|\s*>\s*)?(.*)$", line)
        head, rest = (m.group(1) or ""), m.group(2)
        first = next((c for c in rest if c.isalpha()), "")
        out.append(f"{head}‏{rest}" if not in_code and first and first.isascii() else line)
    return "\n".join(out)


def tell_owner(mr_url: str, reason: str, title: str = "", review: str = "") -> None:
    """Fire and forget: a fresh conversation with the review agent puts a question in front of the owner now
    (ask_owner is the only instant channel a CI peer has: notify_owner/telegram/network are closed to
    peers). It never blocks and never fails the job; the question stays open until he answers."""
    text = (
        "یک بار ابزار ask_owner را صدا بزن (کار دیگری نکن، چیزی را تغییر نده) با تک‌گزینهٔ «دیدم». متن سؤال را خودت بنویس، "
        "مثل همکاری که رودررو به مدیرش خبر می‌دهد: فارسی ساده، حداکثر ۴ خط، دوم‌شخص با «شما» برای امیرحسین، بدون عنوان‌های قالبی، "
        "بدون ایموجی ردیفی و بدون کلمه‌های لاتینِ حکم. خط اول: شمارهٔ MR و عنوان، و نتیجه («برای مرج یک کار مانده» یا «نیاز به تصمیم شما»). "
        "بعد دقیقاً چه چیزی مانع است و چه کاری لازم است، و اینکه صاحب MR خبر دارد یا نه؛ آخرش لینک MR. "
        "اگر نوشتهٔ بازبینی کم‌جزئیات بود، خودت کد MR را با ابزار گیت‌لب بخوان و دقیق بنویس.\n\n"

        f"MR: {mr_url}\nعنوان: {title}\nعلت: {reason[:300]}\n\nنوشتهٔ بازبینی:\n{review[:6000]}\n"
    )
    args = {"message": text, "fresh": True, "background": True, "waitSec": 1, "messageId": f"notify-{os.environ.get('CI_JOB_ID', '0')}"}
    if AGENT:
        args["agent"] = AGENT
    try:
        res = send_when_free(args)
        task_id = str(res.get("taskId") or "")
        # The question reaches the owner as soon as ask_owner runs; the task then waits for his tap and would
        # keep one of the peer's 2 open slots (a third review would be refused). Cancel it once the question is out.
        for _ in range(6):
            if res.get("state") in ("auth-required", "input-required", "completed", "failed", "canceled"):
                break
            res = mcp_call("griffin_wait", {"taskId": task_id, "afterSeq": res.get("seq") or 0, "waitSec": 5})
        cancel_task(task_id)
        log(f"owner told (question sent, state {res.get('state')})")
    except Unavailable as exc:
        log(f"could not tell the owner: {exc}")


def on_term(signum, frame):  # job cancelled (new commit pushed): do not leave the agent working
    cancel_task(RUNNING_TASK["id"])
    sys.exit(UNAVAILABLE)


def main() -> int:
    gl_token = os.environ.get("GITLAB_API_TOKEN", "")
    if not gl_token:
        print("ERROR: GITLAB_API_TOKEN is empty (Masked, NOT Protected).")
        return 1
    if not TOKEN:
        print("WARNING: GRIFFIN_REVIEW_TOKEN is empty - no AI verdict; merge needs a human.")
        print(f"NEEDS_HUMAN mr={os.environ.get('CI_MERGE_REQUEST_PROJECT_URL', '')}/-/merge_requests/{os.environ.get('CI_MERGE_REQUEST_IID', '')} reason=review token missing")
        return UNAVAILABLE
    signal.signal(signal.SIGTERM, on_term)
    project, iid = os.environ["CI_PROJECT_ID"], os.environ["CI_MERGE_REQUEST_IID"]
    mr_url = f"{os.environ.get('CI_MERGE_REQUEST_PROJECT_URL', '')}/-/merge_requests/{iid}"
    try:
        mr = gitlab(f"/projects/{project}/merge_requests/{iid}", gl_token)
        marker = f"<!-- griffin-review sha={mr['sha']} -->"
        notes = gitlab_all(f"/projects/{project}/merge_requests/{iid}/notes?sort=desc", gl_token)
        if any(marker in str(n.get("body") or "") for n in notes):
            log(f"head {mr['sha'][:8]} already reviewed; nothing to do")
            return 0
        verdict_line, answer = review_with_retries(mr, iid, changed_files(project, iid, gl_token))
        text = answer[:MAX_NOTE_CHARS]
        opening = next((l.strip() for l in text.splitlines() if l.strip()), "")
        head = "" if opening == verdict_line else f"{verdict_line}\n\n"
        body = f"#ai-review-summary\n\n{rtl(head + text)}\n\n{marker}"
        gitlab(f"/projects/{project}/merge_requests/{iid}/notes", gl_token, "POST", {"body": body})
    except Unavailable as exc:
        log(f"WARNING: AI review unavailable - {exc}. No verdict; the pipeline goes on and merge needs a human.")
        # One greppable line in the job log: the failed (allowed) job's tail is what tooling can read.
        print(f"NEEDS_HUMAN mr={mr_url} reason=reviewer unavailable: {str(exc)[:120]}")
        tell_owner(mr_url, f"بازبین جواب نداد ({str(exc)[:80]})")
        return UNAVAILABLE
    log(f"review posted: {verdict_line}")
    if not re.search(r"(?<![A-Z_])READY(?![A-Z_])", verdict_line):
        print(f"NEEDS_HUMAN mr={mr_url} reason={verdict_line[:160]}")
        tell_owner(mr_url, verdict_line, str(mr.get("title") or ""), answer)
        return NEEDS_HUMAN
    return 0


if __name__ == "__main__":
    sys.exit(main())
