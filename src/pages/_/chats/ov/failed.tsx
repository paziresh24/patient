import { hamiScreenPage } from '@/modules/hami/hamiScreenPage';
import { getHamiServerSideProps } from '@/modules/hami/hamiPageProps';

// /_/chats/ov/failed — online visit chat-first flow (static route, wins over chats/[[...slug]]).
export const getServerSideProps = getHamiServerSideProps;
export default hamiScreenPage(() => import('@/modules/hami/screens/OvFailedScreen'));
