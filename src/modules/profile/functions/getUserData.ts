import { users } from '../apis/users';

type GetUserData = { user_id: string; slug: string };

export const getUserData = async ({ user_id }: GetUserData) => {
  const { data: response } = await users({ user_id });
  const firstItemData = response.users?.[0] as Record<string, string>;

  return {
    ...firstItemData,
  };
};
