import { createContext, useContext } from "react";

const SessionContext = createContext({
  canParticipate: false,
});

export function useSession() {
  return useContext(SessionContext);
}

export function SessionProvider({ canParticipate, children }) {
  return (
    <SessionContext.Provider value={{ canParticipate }}>
      {children}
    </SessionContext.Provider>
  );
}
