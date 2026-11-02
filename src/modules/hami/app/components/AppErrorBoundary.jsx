/**
 * اگر هر بخشی از برنامه هنگام نمایش خطا بدهد، به‌جای صفحه‌ی سفید یک پیام کوتاه و دکمه‌ی
 * «بارگذاری دوباره» دیده می‌شود. اگر خطا از فایلِ نسخه‌ی قبلی است (بعد از انتشار نسخه‌ی تازه)،
 * خودش نسخه‌ی تازه را بار می‌کند.
 */

import { Component } from "react";
import { isChunkLoadError } from "../utils/chunkLoadError";
import { recoverFromStaleBundle } from "../utils/staleBundleRecovery";

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error("[app] render failed", error, info?.componentStack);
    if (isChunkLoadError(error)) recoverFromStaleBundle("error-boundary");
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div dir="rtl" role="alert" className="flex min-h-screen flex-col items-center justify-center bg-slate-100 p-3">
        <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <p className="m-0 text-base font-medium text-slate-900">صفحه درست باز نشد.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-12 w-full cursor-pointer rounded-xl border-none bg-primary px-5 font-medium text-white active:opacity-90"
          >
            بارگذاری دوباره
          </button>
        </div>
      </div>
    );
  }
}
