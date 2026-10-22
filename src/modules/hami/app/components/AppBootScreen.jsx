/**
 * Shell بارگذاری اولیه — چیدمان لیست گفتگوها با اسکلتون،
 * برای انتقال نرم از HTML boot-loader به اپ.
 * دسکتاپ: split-pane (لیست + پنل خالی گفتگو).
 */
import { useMemo } from "react";
import ChatsListBootContent from "./ChatsListBootContent";
import ChatsEmptyPaneSkeleton from "./skeleton/ChatsEmptyPaneSkeleton";
import { resolveSplitListPaneWidth } from "../utils/splitListPaneWidth";
import { useDesktopSplitLayout } from "../hooks/useMediaQuery";
import cn from "@/common/utils/classNames";
// shared wallpaper tokens (.chats-shell__wallpaper, .chat-page--list); move to the shared css registry, then drop this line
import "../styles/messenger-wallpaper.css";

export default function AppBootScreen({ label = "در حال آماده‌سازی", showStories = true }) {
  const isDesktopSplit = useDesktopSplitLayout();
  const listPaneWidth = useMemo(
    () => (isDesktopSplit ? resolveSplitListPaneWidth() : null),
    [isDesktopSplit]
  );

  return (
    <div
      className="min-h-[100dvh] bg-slate-100"
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="min-h-[100dvh] [@media(min-width:1081px)]:flex [@media(min-width:1081px)]:h-dvh [@media(min-width:1081px)]:min-h-0 [@media(min-width:1081px)]:items-stretch [@media(min-width:1081px)]:justify-center [@media(min-width:1081px)]:overflow-hidden [@media(min-width:1081px)]:bg-slate-100">
        <div className="mx-auto min-h-[100dvh] w-full max-w-[1080px] bg-slate-100 [@media(min-width:1081px)]:m-0 [@media(min-width:1081px)]:h-full [@media(min-width:1081px)]:min-h-0 [@media(min-width:1081px)]:max-w-none [@media(min-width:1081px)]:overflow-hidden [@media(min-width:1081px)]:bg-transparent">
          <div
            className="chats-shell__wallpaper !bg-none !bg-slate-100 h-full min-h-[100dvh] w-full [--chats-shell-inner-radius:14px] [@media(min-width:1081px)]:flex [@media(min-width:1081px)]:min-h-0 [@media(min-width:1081px)]:flex-row [@media(min-width:1081px)]:overflow-hidden [@media(min-width:1081px)]:[background-attachment:scroll] [@media(min-width:1400px)]:[--chats-shell-inner-radius:16px]"
            style={
              listPaneWidth != null
                ? { "--chats-list-pane-width": `${listPaneWidth}px` }
                : undefined
            }
          >
            <aside
              className={cn(
                "flex h-full min-h-[100dvh] w-full flex-col bg-slate-100",
                // دسکتاپ: ستون لیست مثل ChatsShell
                "[@media(min-width:1081px)]:relative [@media(min-width:1081px)]:isolate [@media(min-width:1081px)]:z-[2] [@media(min-width:1081px)]:min-h-0 [@media(min-width:1081px)]:w-[var(--chats-list-pane-width,380px)] [@media(min-width:1081px)]:min-w-0 [@media(min-width:1081px)]:max-w-none [@media(min-width:1081px)]:flex-[0_0_var(--chats-list-pane-width,380px)] [@media(min-width:1081px)]:overflow-hidden [@media(min-width:1081px)]:overflow-x-clip [@media(min-width:1081px)]:bg-transparent [@media(min-width:1081px)]:[contain:layout_paint]",
                "[@media(min-width:1081px)]:[border-start-end-radius:var(--chats-shell-inner-radius)] [@media(min-width:1081px)]:[border-end-end-radius:var(--chats-shell-inner-radius)]",
                "[@media(min-width:1081px)]:before:pointer-events-none [@media(min-width:1081px)]:before:absolute [@media(min-width:1081px)]:before:inset-0 [@media(min-width:1081px)]:before:z-0 [@media(min-width:1081px)]:before:bg-slate-100 [@media(min-width:1081px)]:before:content-[''] [@media(min-width:1081px)]:before:[border-end-end-radius:inherit] [@media(min-width:1081px)]:before:[border-start-end-radius:inherit]",
                "[@media(min-width:1081px)]:after:pointer-events-none [@media(min-width:1081px)]:after:absolute [@media(min-width:1081px)]:after:inset-0 [@media(min-width:1081px)]:after:z-[5] [@media(min-width:1081px)]:after:border-e [@media(min-width:1081px)]:after:border-slate-200 [@media(min-width:1081px)]:after:content-[''] [@media(min-width:1081px)]:after:[border-end-end-radius:inherit] [@media(min-width:1081px)]:after:[border-start-end-radius:inherit]"
              )}
              aria-label="لیست گفتگوها"
            >
              <header
                className={cn(
                  "mt-[env(safe-area-inset-top,0px)] box-border flex h-14 min-w-0 shrink-0 items-center justify-between gap-2 overflow-hidden bg-slate-100 px-5",
                  "[@media(min-width:1081px)]:relative [@media(min-width:1081px)]:z-[1] [@media(min-width:1081px)]:w-auto [@media(min-width:1081px)]:max-w-none [@media(min-width:1081px)]:self-stretch"
                )}
              >
                <div className="inline-flex min-w-0 flex-[1_1_auto] items-center gap-[5px] overflow-hidden">
                  <img src="/hami-logo.svg" alt="" className="h-6 w-6 shrink-0 rounded-md object-contain" width={24} height={24} />
                  <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-xl font-bold leading-none text-brand">حامی</span>
                  <span className="ms-1 shrink-0 whitespace-nowrap rounded bg-brand px-1.5 py-0.5 text-[10px] font-medium leading-[1.2] text-white">پذیرش ۲۴</span>
                </div>
                <div className="flex shrink-0 items-center gap-1" aria-hidden>
                  <span className="h-10 w-10 rounded-full bg-slate-200" />
                  <span className="h-10 w-10 rounded-full bg-slate-200" />
                </div>
              </header>
              <div className="flex min-h-0 flex-[1_1_0] flex-col overflow-hidden pt-1.5 [@media(min-width:1081px)]:relative [@media(min-width:1081px)]:z-[1] [@media(min-width:1081px)]:w-full [@media(min-width:1081px)]:min-w-0 [@media(min-width:1081px)]:max-w-full [@media(min-width:1081px)]:overflow-x-clip">
                <ChatsListBootContent showStories={showStories} animate={false} listCount={7} />
              </div>
            </aside>
            <main className="hidden [@media(min-width:1081px)]:block [@media(min-width:1081px)]:h-full [@media(min-width:1081px)]:min-h-0 [@media(min-width:1081px)]:min-w-0 [@media(min-width:1081px)]:flex-[1_1_auto] [@media(min-width:1081px)]:overflow-hidden [@media(min-width:1081px)]:bg-transparent" aria-hidden="true">
              <ChatsEmptyPaneSkeleton />
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
