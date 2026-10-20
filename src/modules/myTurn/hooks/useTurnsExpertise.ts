import { useQueries } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { DoctorExpertiseResponse, getDoctorExpertise } from '@/common/apis/services/doctor/getDoctorExpertise';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';

interface TurnDoctorInfo {
  slug?: string;
  display_expertise?: string;
  expertises?: Partial<DoctorExpertiseResponse>[];
}

/**
 * Display expertise of each turn's doctor. The visits API no longer carries expertises, so they are
 * fetched from drprofile in the client: one request per distinct slug, shared with the profile cache.
 * Returns '' until a doctor's expertise arrives (or when drprofile has none).
 */
export const useTurnsExpertise = (books: { doctor_info?: TurnDoctorInfo }[]) => {
  const slugs = Array.from(
    new Set(
      books
        .map(turn => turn.doctor_info)
        .filter(info => info?.slug && !info.display_expertise && !info.expertises?.length)
        .map(info => info!.slug!),
    ),
  );

  const queries = useQueries({
    queries: slugs.map(slug => ({
      queryKey: [ServerStateKeysEnum.SlugProfile, 'doctor-expertise', slug],
      queryFn: () => getDoctorExpertise(slug),
      staleTime: 1000 * 60 * 60,
    })),
  });

  const expertisesBySlug: Record<string, DoctorExpertiseResponse[] | undefined> = {};
  slugs.forEach((slug, index) => (expertisesBySlug[slug] = queries[index]?.data));

  return (doctorInfo?: TurnDoctorInfo): string => {
    if (doctorInfo?.display_expertise) return doctorInfo.display_expertise;
    const expertise = doctorInfo?.expertises?.length ? doctorInfo.expertises[0] : expertisesBySlug[doctorInfo?.slug ?? '']?.[0];
    if (!expertise) return '';
    return getDisplayDoctorExpertise({
      aliasTitle: expertise.alias_title!,
      degree: expertise.degree?.name!,
      expertise: expertise.expertise?.name!,
    });
  };
};
