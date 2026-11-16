import { hamiScreenPage } from '@/modules/hami/hamiScreenPage';
import { getHamiServerSideProps } from '@/modules/hami/hamiPageProps';

// Support, inside the native messenger: the same screens as /_/chats (the list, a chat, a new ticket),
// mounted under /_/support and talking to the support web services (see hami/app/support/mode.js).
export const getServerSideProps = getHamiServerSideProps;
export default hamiScreenPage(() => import('@/modules/hami/screens/ChatsScreen'));
