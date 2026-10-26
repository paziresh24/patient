import Text from '@/common/components/atom/text';
import Recommend from '@/modules/booking/components/recommend';

interface RecommendWrapperProps {
  city: any;
  doctorId: string;
  groupExpertise: any;
  expertises?: any[];
  clickRecommendEvent: any;
}

export const RecommendWrapper = ({ city, groupExpertise, doctorId, clickRecommendEvent, expertises }: RecommendWrapperProps) => {
  return (
    <div className="flex flex-col space-y-3 md:hidden">
      <Text fontWeight="bold" className="px-4 leading-6 md:px-0 line-clamp-1">
        سایر سرویس دهندگان آنلاین {groupExpertise.name}{' '}
        <Text fontWeight="medium" fontSize="sm">
          منتخب مراجعین
        </Text>
      </Text>
      <Recommend
        className="pr-4 md:pr-0"
        doctorId={doctorId}
        category={
          expertises?.filter((item: any) => item.alias_title)?.[0]?.alias_title
            ? expertises?.filter((item: any) => item.alias_title)?.[0]?.alias_title
            : expertises?.filter((item: any) => item.expertise_id !== 325)?.map((expertise: any) => expertise.expertise_name)[0]
        }
        city={city.en_slug}
        clickRecommendEvent={clickRecommendEvent}
        limit={3}
      />
    </div>
  );
};

export default RecommendWrapper;
