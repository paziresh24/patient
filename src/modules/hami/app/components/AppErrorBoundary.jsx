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
      <div
        dir="rtl"
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p className="m-0">صفحه درست باز نشد.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="cursor-pointer rounded-full border-none bg-primary px-5 py-2.5 text-white"
        >
          بارگذاری دوباره
        </button>
      </div>
    );
  }
}
