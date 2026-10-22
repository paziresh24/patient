/**
 * Stories page: strip at top; clicking a story goes to /stories/:id.
 */

import StoriesStrip from "./StoriesStrip";
import "./StoriesPage.css";

export default function StoriesPage() {
  return (
    <div className="stories-page" dir="rtl">
      <StoriesStrip />
      <p className="stories-page-hint">روی هر استوری کلیک کنید تا مشاهده شود.</p>
    </div>
  );
}
