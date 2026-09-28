import Skeleton from '@/common/components/atom/skeleton/skeleton';
import type { SectionId } from '@/modules/profile/utils/sectionReadiness';

// Median rendered height (px) at 412px width, measured 2026-09-28 on 3 real profiles from
// /s/tehran/internal/ (production build at https://local.paziresh24.com). Re-measure if a
// section's design changes. See task-5-report.md for the per-doctor measurements.
export const SECTION_SKELETON_HEIGHT: Record<SectionId, number> = {
  head: 277,
  booking: 427,
  risman: 427, // absent on all 3 sampled doctors — closest similar card: booking (online-visit widget)
  about: 3310,
  credentials: 192, // absent on all 3 (microservice-backend-only) — closest similar: its own dynamic-import loading skeleton (12rem)
  gallery: 128, // absent on all 3 (no gallery images) — closest similar: its own dynamic-import loading skeleton (8rem)
  waiting: 268,
  centers: 663,
  reviews: 2275,
  widgets: 64, // absent on all 3 (no hamdast section_one widgets) — closest similar: Hamdast's own loading skeleton (4rem)
  insurance: 120, // absent on all 3 (no biko insurance data) — closest similar card: a compact banner card
  seo: 194,
  recommend: 44,
};

const HEAD_VARIANT: SectionId[] = ['head'];
const BOOKING_VARIANT: SectionId[] = ['booking'];

export const ProfileSectionSkeleton = ({ id }: { id: SectionId }) => {
  const h = SECTION_SKELETON_HEIGHT[id];

  if (HEAD_VARIANT.includes(id)) {
    return (
      <div className="bg-white p-4 flex flex-col gap-3" style={{ height: h }} aria-busy="true">
        <div className="flex gap-3 items-center">
          <Skeleton w="85px" h="85px" rounded="full" />
          <div className="flex flex-col gap-2 flex-grow">
            <Skeleton w="60%" h="1.25rem" rounded="md" />
            <Skeleton w="40%" h="1rem" rounded="md" />
          </div>
        </div>
      </div>
    );
  }

  if (BOOKING_VARIANT.includes(id)) {
    return (
      <div className="bg-white p-4 flex flex-col gap-3 md:rounded-lg" style={{ height: h }} aria-busy="true">
        <Skeleton w="50%" h="1.25rem" rounded="md" />
        <div className="flex gap-2">
          <Skeleton w="30%" h="2.5rem" rounded="md" />
          <Skeleton w="30%" h="2.5rem" rounded="md" />
          <Skeleton w="30%" h="2.5rem" rounded="md" />
        </div>
        <Skeleton w="100%" h="3rem" rounded="md" />
      </div>
    );
  }

  return (
    <div className="bg-white p-4 flex flex-col gap-3 md:rounded-lg" style={{ height: h }} aria-busy="true">
      <Skeleton w="40%" h="1.25rem" rounded="md" />
      <Skeleton w="100%" h="1rem" rounded="md" />
      <Skeleton w="85%" h="1rem" rounded="md" />
    </div>
  );
};
