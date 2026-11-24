/** The «دستیارهای سلامتی» button (flag `home-page::health-assistants-button`, evaluated on the server for the lean home). */
import Button from '@/common/components/atom/button';
import ChevronIcon from '@/common/components/icons/chevron';
import { useRouter } from 'next/router';

const HealthAssistantsIsland = () => {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3 w-full lg:w-[50rem]">
      <div className="flex items-center gap-5 w-full">
        <div className="h-px bg-[#386BFC]/15 w-full" />
      </div>
      <Button
        variant="secondary"
        className="border-[#BECEFD] h-16 bg-[#F1F4FF] shadow-sm justify-between font-semibold shadow-[#3262EB]/10"
        onClick={() => router.push('/s/?result_type=ابزارک%E2%80%8Cهای+سلامتی&text=ابزارک&ref=HomePageIcon')}
      >
        <div className="flex gap-1 items-center">
          <div className="flex flex-col items-start">
            <span>دستیارهای سلامتی</span>
            <span className="font-normal text-xs">تشخیص کمبود آهن، تفسیر آزمایش و ...</span>
          </div>
        </div>
        <ChevronIcon dir="left" />
      </Button>
    </div>
  );
};
export default HealthAssistantsIsland;
