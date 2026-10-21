/**
 * «ویزیت آنلاین سازمانی» on the real pages — only for the one rolled-out account (rollout.ts).
 * Every piece renders nothing for anyone else and on the server. Loaded lazily, for signed-in users only;
 * the price pieces that run in every search card live in livePrices.tsx.
 */
import { OrganizationLogo } from './components/organizationLogo';
import { CorporateHomeNote, CorporateWelcome } from './components/personal';
import { useCorporateMember } from './rollout';

/** Header, after the Paziresh24 logo: the site's partner co-branding (dashed divider + partner logo). */
export const CorporateHeaderMark = ({ size = 'mobile' }: { size?: 'mobile' | 'desktop' }) => {
  const member = useCorporateMember();
  if (!member) return null;
  return (
    <>
      <hr className="h-8 rounded-full border border-dashed border-slate-300" />
      <OrganizationLogo organization={member.plan.organization} height={size === 'mobile' ? 26 : 32} />
    </>
  );
};

/** Home, under the search box. */
export const CorporateHomeEntry = () => {
  const member = useCorporateMember();
  if (!member) return null;
  return <CorporateHomeNote plan={member.plan} />;
};

/** Top of the search results. */
export const CorporateSearchWelcome = ({ className }: { className?: string }) => {
  const member = useCorporateMember();
  if (!member) return null;
  return <CorporateWelcome plan={member.plan} firstName={member.firstName} className={className} />;
};
