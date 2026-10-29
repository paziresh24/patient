import { useDeleteBookmark } from '@/common/apis/services/bookmarks/deleteBookmark';
import { useGetBookMarksList } from '@/common/apis/services/bookmarks/getBookmarksList';
import DropDown from '@/common/components/atom/dropDown';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text';
import ThreeDotsIcon from '@/common/components/icons/threeDots';
import TrashIcon from '@/common/components/icons/trash';
import { DoctorParams } from '@/common/types/doctorParams';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';
import { splunkInstance } from '@/common/services/splunk';
import DoctorInfo from '@/modules/myTurn/components/doctorInfo';
import getConfig from 'next/config';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { picUserImageUrl } from '@/common/utils/picUserImageUrl';
const { publicRuntimeConfig } = getConfig();

export const BookmarksList = () => {
  const { data, mutate, isSuccess, isLoading } = useGetBookMarksList();
  const deleteBookmark = useDeleteBookmark();
  const router = useRouter();
  const isFromDashboard = router.asPath?.startsWith('/dashboard/bookmarks') ?? false;

  useEffect(() => {
    mutate();
  }, []);

  const handleDeleteDoctorInBookmarkList = async (slug: string) => {
    await deleteBookmark.mutateAsync({
      slug,
    });
    mutate();
  };

  const handleProfileClick = (item: DoctorParams) => {
    if (isFromDashboard) {
      // Send click event to Splunk for dashboard bookmarks
      splunkInstance('doctor-profile').sendEvent({
        group: 'dashboard_bookmarks_profile_click',
        type: 'profile_click',
        event: {
          slug: item.slug ?? null,
          doctor_id: item.id ?? null,
          doctor_name: `${item.name} ${item.family}`,
          doctor_url: item.doctor_url ?? null,
          server_id: item.server_id ?? null,
          expertise: getDisplayDoctorExpertise({
            aliasTitle: item.expertises?.[0]?.alias_title ?? '',
            degree: item.expertises?.[0]?.degree?.name ?? '',
            expertise: item.expertises?.[0]?.expertise?.name ?? '',
          }),
          referrer: 'dashboard/bookmarks',
          current_url: typeof window !== 'undefined' ? window.location.href : null,
          timestamp: new Date().toISOString(),
        },
      });
    }
  };

  return (
    <div className="grid w-full gap-3 md:grid-cols-2 gap-y-4">
      {isLoading && <BookmarkListLoading />}
      {isSuccess && data?.data?.result?.length === 0 && <Text className="text-slate-400">پزشک ذخیره شده ای در لیست شما نیست.</Text>}
      {isSuccess &&
        data?.data?.result?.map((item: DoctorParams) => (
          <div key={item.id} className="relative flex flex-col items-end justify-between px-2 pb-4 border-b border-slate-100 space-s-1">
            <Link href={item.doctor_url ?? '#'} className="w-full" onClick={() => handleProfileClick(item)}>
              <BookmarkDoctorInfo item={item} />
            </Link>
            <DropDown
              items={[
                {
                  id: 0,
                  name: 'حذف از لیست',
                  icon: <TrashIcon />,
                  action: () => handleDeleteDoctorInBookmarkList(item.slug ?? '#'),
                },
              ]}
              element={
                <div className="absolute top-0 flex items-center justify-center w-6 h-6 cursor-pointer" data-testid="turn-drop-down-button">
                  <ThreeDotsIcon className="w-4 h-4" />
                </div>
              }
            />
          </div>
        ))}
    </div>
  );
};

// Same photo source as the doctor profile (pic service by user_id), then the old centre image, then initials.
const bookmarkAvatarSources = (item: DoctorParams) => {
  const sources: string[] = [];
  if (item.user_id) sources.push(picUserImageUrl(item.user_id));
  // An image with no file name (/getImage/p24/search-men/) answers 400 and leaves a blank circle.
  if (item.image && !item.image.trim().endsWith('/')) sources.push(getImageUrl(item.image, publicRuntimeConfig.CDN_BASE_URL));
  return sources;
};

export const BookmarkDoctorInfo = ({ item }: { item: DoctorParams }) => {
  const [failedSources, setFailedSources] = useState(0);
  const avatar = bookmarkAvatarSources(item)[failedSources] ?? '';

  return (
    <DoctorInfo
      firstName={item.name}
      lastName={item.family}
      avatar={avatar}
      onAvatarError={() => setFailedSources(count => count + 1)}
      expertise={getDisplayDoctorExpertise({
        aliasTitle: item.expertises?.[0]?.alias_title ?? '',
        degree: item.expertises?.[0]?.degree?.name ?? '',
        expertise: item.expertises?.[0]?.expertise?.name ?? '',
      })}
    />
  );
};

const BookmarkListLoading = () => {
  return (
    <>
      <Skeleton w="100%" h="6rem" rounded="lg" />
      <Skeleton w="100%" h="6rem" rounded="lg" />
      <Skeleton w="100%" h="6rem" rounded="lg" />
    </>
  );
};
