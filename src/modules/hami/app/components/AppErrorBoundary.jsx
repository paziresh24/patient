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
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 24,
          textAlign: "center",
          fontFamily: "IRANSansXV, Tahoma, sans-serif",
        }}
      >
        <p style={{ margin: 0 }}>صفحه درست باز نشد.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            padding: "10px 20px",
            borderRadius: 999,
            border: "none",
            background: "#3861fb",
            color: "#fff",
            font: "inherit",
            cursor: "pointer",
          }}
        >
          بارگذاری دوباره
        </button>
      </div>
    );
  }
}
