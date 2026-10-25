import { GetServerSidePropsContext } from 'next/types';

// The messenger's old /tickets URLs → the chats.
export const getServerSideProps = async ({ params }: GetServerSidePropsContext) => {
  const id = ([] as string[]).concat(params?.id ?? [])[0];
  return { redirect: { destination: id ? `/_/chats/${encodeURIComponent(id)}/` : '/_/chats/', permanent: false } };
};

const Page = () => null;
export default Page;
