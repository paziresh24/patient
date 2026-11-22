import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text';

/** Loading / error states of the widget pages. */
export const WidgetState = ({ children, error, onRetry }: { children?: React.ReactNode; error?: boolean; onRetry?: () => void }) => (
  <div dir="rtl" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center">
    {error ? (
      <>
        <Text fontWeight="medium">ویجت‌ها بارگذاری نشد.</Text>
        <Text fontSize="sm" className="text-slate-500">اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.</Text>
        <Button variant="secondary" size="sm" onClick={onRetry}>تلاش دوباره</Button>
      </>
    ) : (
      children
    )}
  </div>
);

export default WidgetState;
