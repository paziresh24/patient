import { hamiScreenPage } from '@/modules/hami/hamiScreenPage';
import { getHamiServerSideProps } from '@/modules/hami/hamiPageProps';

// The chat list, every chat and the chat settings are one Next page: moving between them is a
// shallow route change (no data request, nothing remounted), so switching chats is instant.
export const getServerSideProps = getHamiServerSideProps;
export default hamiScreenPage(() => import('@/modules/hami/screens/ChatsScreen'));
