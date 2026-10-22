import { useGetSubuser } from '@/common/apis/services/auth/subuser/getSubuser';
import { UserInfo, useUserInfoStore } from '@/modules/login/store/userInfo';
import orderBy from 'lodash/orderBy';
import { useEffect } from 'react';

/**
 * The people the account books for, as the regular booking flow lists them: the account owner first, then
 * their saved people (newest first). Read from the platform while `active` (signed in and on screen).
 */
export const usePatients = (active: boolean) => {
  const owner = useUserInfoStore(state => state.info);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const { data, mutate, isLoading, isSuccess, isError } = useGetSubuser();

  useEffect(() => {
    if (active && isLogin) mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, isLogin]);

  const saved: UserInfo[] = orderBy((data?.data?.result as UserInfo[] | undefined) ?? [], 'created_at', 'desc').filter(
    person => person.id && String(person.id) !== String(owner.id),
  );
  const people = isLogin && owner.id ? [owner, ...saved] : saved;
  /** The person with this id among the account's people (null: not found, e.g. deleted since). */
  const find = (id?: string | null) => (id ? people.find(person => String(person.id) === String(id)) ?? null : null);
  return { owner, people, find, refresh: mutate, loaded: isSuccess || isError, loading: isLoading };
};
