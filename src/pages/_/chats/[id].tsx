import { hamiScreenPage } from '@/modules/hami/hamiScreenPage';
import { getHamiServerSideProps } from '@/modules/hami/hamiPageProps';

export const getServerSideProps = getHamiServerSideProps;
export default hamiScreenPage(() => import('@/modules/hami/screens/ChatScreen'), { chatDetail: true });
