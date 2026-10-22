import { createContext, useContext, useState, useEffect, useMemo } from "react";
import {
  fetchAuthMe,
  getUserRemoteId,
  getUserDisplayName,
  isAuthMeAdmin,
} from "../api/authMe";

const CurrentUserContext = createContext(null);

export function useCurrentUser() {
  return useContext(CurrentUserContext);
}

export function CurrentUserProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchAuthMe()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      remoteId: getUserRemoteId(user),
      displayName: getUserDisplayName(user),
      isAdmin: isAuthMeAdmin(user),
      loading,
    }),
    [user, loading]
  );

  return (
    <CurrentUserContext.Provider value={value}>
      {children}
    </CurrentUserContext.Provider>
  );
}
