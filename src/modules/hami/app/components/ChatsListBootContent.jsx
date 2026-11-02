/**
 * محتوای اسکلتون لیست گفت‌وگو — استوری + آیتم‌ها
 * در boot اولیه، AuthGate و ChatsList مشترک از این استفاده می‌کنند.
 */
import StoriesStripSkeleton from "./skeleton/StoriesStripSkeleton";
import ChatsListSkeleton from "./skeleton/ChatsListSkeleton";
import { STORIES_ENABLED } from "../constants/features";

export default function ChatsListBootContent({
  showStories = true,
  listCount = 7,
  animate = false,
}) {
  return (
    <>
      {showStories && STORIES_ENABLED && <StoriesStripSkeleton animate={animate} />}
      <ChatsListSkeleton count={listCount} animate={animate} />
    </>
  );
}
