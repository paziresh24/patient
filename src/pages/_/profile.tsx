import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import useCustomize from '@/common/hooks/useCustomize';
import { useIsDoctor } from '@/common/hooks/useIsDoctor';
import DoctorProfileSettings from '@/modules/doctorHome/components/doctorProfileSettings';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useRouter } from 'next/router';
import { ReactElement, useEffect } from 'react';

/**
 * Doctor «پروفایل» tab of the new app's floating nav (see doctorProfileSettings).
 * A patient who lands here gets the patient's own profile page (the mirror of /patient sending doctors to /_/).
 */
const Page = () => {
  const router = useRouter();
  const { customize } = useCustomize();
  const isDoctor = useIsDoctor();
  const userId = useUserInfoStore(state => state.info?.id);
  const loading = useUserInfoStore(state => state.pending || state.doctorProfilePending || state.doctorSlugPending);
  // Only once the account is fully known: a doctor whose provider data is still loading must not be sent away.
  const isPatient = !!userId && !loading && !isDoctor && !customize.partnerKey;

  useEffect(() => {
    if (isPatient) router.replace('/patient');
  }, [isPatient]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <Seo title="پروفایل" noIndex />
      {!isPatient && <DoctorProfileSettings />}
    </>
  );
};

Page.getLayout = function getLayout(page: ReactElement) {
  return (
    // The page draws its own bar on phones; the site header is only for wide screens.
    <div className="contents [&_[data-site-header]]:hidden md:[&_[data-site-header]]:contents">
      <LayoutWithHeaderAndFooter {...page.props.config} className="bg-[#EFEFF4]" shouldShowPromoteApp={false} showHeader showFooter={false}>
        {page}
      </LayoutWithHeaderAndFooter>
    </div>
  );
};

/** Keep a data-fetching export so next-translate preserves getLayout (same as /_/). */
export const getStaticProps = async () => {
  return { props: {} };
};

export default Page;
