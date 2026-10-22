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
import "./AppBootScreen.css";

export default function AppBootScreen({ label = "در حال آماده‌سازی", showStories = true }) {
  const isDesktopSplit = useDesktopSplitLayout();
  const listPaneWidth = useMemo(
    () => (isDesktopSplit ? resolveSplitListPaneWidth() : null),
    [isDesktopSplit]
  );

  return (
    <div className="app-boot" dir="rtl" role="status" aria-live="polite" aria-busy="true" aria-label={label}>
      <div className="app-boot__layout">
        <div className="app-boot__window">
          <div
            className="app-boot__shell app-boot__shell--split chats-shell__wallpaper"
            style={
              listPaneWidth != null
                ? { "--chats-list-pane-width": `${listPaneWidth}px` }
                : undefined
            }
          >
            <aside className="app-boot__list-pane" aria-label="لیست گفتگوها">
              <header className="app-boot__header">
                <div className="app-boot__brand">
                  <img src="/hami-logo.svg" alt="" className="app-boot__brand-logo" width={24} height={24} />
                  <span className="app-boot__brand-text">حامی</span>
                  <span className="app-boot__brand-tag">پذیرش ۲۴</span>
                </div>
                <div className="app-boot__header-actions" aria-hidden>
                  <span className="app-boot__icon-placeholder" />
                  <span className="app-boot__icon-placeholder" />
                </div>
              </header>
              <div className="app-boot__list">
                <ChatsListBootContent showStories={showStories} animate={false} listCount={7} />
              </div>
            </aside>
            <main className="app-boot__detail" aria-hidden="true">
              <ChatsEmptyPaneSkeleton />
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
