import { LoadingApps } from '@/modules/dashboard/components/loading';
import { useDoctorHomeContext } from '@/modules/doctorHome/hooks/useDoctorHomeContext';
import { useMyDoctor } from '@/modules/doctorReviews/hooks';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ReactNode, useEffect } from 'react';
import { DoctorReviewsV2 } from './DoctorReviewsV2';

export const REVIEWS_V2_PATH = '/dashboard/ravi/docside';
export const loginUrlFor = (path: string) => `/login?redirect_url=${encodeURIComponent(path)}`;

const Centered = ({ children }: { children: ReactNode }) => <div className="flex flex-grow items-center justify-center p-6 text-center">{children}</div>;

/** Content of the page: waits for the session, sends guests to login, tells non-doctors this page is not for them. */
const Doctor = ({ slug, doctorUserId }: { slug?: string; doctorUserId?: string }) => {
  const me = useMyDoctor();
  const finalSlug = me.slug ?? slug;
  if (me.isLoading && !finalSlug) return <Centered><LoadingApps /></Centered>;
  if (!finalSlug) return <Centered><p className="text-sm text-slate-600">برای دیدن نظرات باید با حساب پزشک وارد شوید.</p></Centered>;
  return <DoctorReviewsV2 slug={finalSlug} doctorUserId={me.doctorUserId ?? doctorUserId} />;
};

export const DoctorReviewsV2Page = ({ loginRedirectPath = REVIEWS_V2_PATH }: { loginRedirectPath?: string } = {}) => {
  const router = useRouter();
  const user = useUserInfoStore(state => state.info);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const pending = useUserInfoStore(state => state.pending);
  const { isDoctor, slug } = useDoctorHomeContext(user);

  useEffect(() => {
    if (!pending && !isLogin) void router.replace(loginUrlFor(loginRedirectPath));
  }, [pending, isLogin, router, loginRedirectPath]);

  if (pending || !isLogin) return <Centered><LoadingApps /></Centered>;
  if (!isDoctor) {
    return (
      <Centered>
        <div className="space-y-3">
          <p className="text-base font-bold text-slate-800">این صفحه مخصوص پزشکان است.</p>
          <Link href="/dashboard" className="text-sm font-bold text-primary">
            بازگشت به داشبورد
          </Link>
        </div>
      </Centered>
    );
  }
  return <Doctor slug={slug} doctorUserId={user?.id != null ? String(user.id) : undefined} />;
};
