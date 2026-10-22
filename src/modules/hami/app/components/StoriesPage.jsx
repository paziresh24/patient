/**
 * Stories page: strip at top; clicking a story goes to /stories/:id.
 */

import StoriesStrip from "./StoriesStrip";

export default function StoriesPage() {
  return (
    <div className="stories-page min-h-full bg-slate-100" dir="rtl">
      <StoriesStrip />
      <p className="m-0 px-4 py-3 text-sm text-slate-500">روی هر استوری کلیک کنید تا مشاهده شود.</p>
    </div>
  );
}
