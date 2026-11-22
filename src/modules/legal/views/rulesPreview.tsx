import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import Rules from './rules';

const CANONICAL_URL = 'https://www.paziresh24.com/rules/';

/** The new rules page, shown only in a browser that opted in with `?rules_preview=1` (noindex until approved). */
export const RulesPreview = () => (
  <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} className="bg-[#F2F2F2]">
    <Seo
      title="قوانین و مقررات پذیرش۲۴"
      description="قوانین و مقررات نوبت‌دهی آنلاین، ویزیت آنلاین و انتشار نظر در پذیرش۲۴، و قوانین ویژه پزشکان و مراکز درمانی."
      canonicalUrl={CANONICAL_URL}
      noIndex
    />
    <Rules />
  </LayoutWithHeaderAndFooter>
);

export default RulesPreview;
